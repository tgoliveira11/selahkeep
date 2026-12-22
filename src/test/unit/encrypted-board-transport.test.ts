import { expect, it, vi } from "vitest";
import { apiClient } from "@/lib/api-client/client";
import { kanbanApi } from "@/lib/api-client/kanban";
import {
  noteAttachmentsApi,
  storageUsageApi,
} from "@/lib/api-client/note-attachments";
import { generateAesKey } from "@/lib/crypto-client/aes-gcm";
import {
  encryptAttachment,
  decryptAttachment,
} from "@/lib/crypto-client/note-attachments";
import {
  encryptKanbanBoard,
  encryptKanbanVersion,
  wrapBoardKey,
} from "@/lib/crypto-client/kanban";
import { createStandaloneKanbanBoard } from "@/lib/notes/kanban-from-note";
import { wrapNoteKey } from "@/lib/crypto-client/note-key";

vi.mock("@/lib/api-client/client", () => ({
  apiClient: {
    get: vi.fn(async () => ({})),
    put: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}));
const secret = "SENTINEL-PRIVATE-LETTER-DO-NOT-STORE-PLAINTEXT-12345";
const user = crypto.randomUUID();
it.each(["note", "board"] as const)(
  "protects %s attachment bytes and metadata across HTTP and rejects substitution",
  async (kind) => {
    vi.clearAllMocks();
    const vault = await generateAesKey(),
      id = crypto.randomUUID(),
      owner = { kind, id };
    const wrapped = await (kind === "note" ? wrapNoteKey : wrapBoardKey)(
      user,
      id,
      await generateAesKey(),
      vault,
    );
    const file = new File([secret], secret, {
      type: kind === "note" ? "text/plain" : "",
    });
    const record = await encryptAttachment(
      user,
      crypto.randomUUID(),
      file,
      wrapped,
      vault,
    );
    const clear = await decryptAttachment(record, wrapped, vault);
    expect(clear.metadata).toEqual({
      filename: secret,
      sizeBytes: file.size,
      mimeType: file.type || "application/octet-stream",
    });
    expect(new TextDecoder().decode(clear.bytes)).toBe(secret);
    expect(record.ciphertextBytes).toBeGreaterThan(file.size);
    await expect(
      decryptAttachment({ ...record, id: crypto.randomUUID() }, wrapped, vault),
    ).rejects.toThrow();
    await expect(
      decryptAttachment(record, wrapped, await generateAesKey()),
    ).rejects.toThrow();
    const path =
      "/api/" +
      (kind === "note" ? "notes" : "kanban") +
      "/" +
      id +
      "/attachments";
    await noteAttachmentsApi.create(owner, record);
    expect(apiClient.post).toHaveBeenCalledWith(path, record);
    expect(JSON.stringify(vi.mocked(apiClient.post).mock.calls)).not.toContain(
      secret,
    );
    await noteAttachmentsApi.get(owner, record.id);
    expect(apiClient.get).toHaveBeenCalledWith(path + "/" + record.id);
    await noteAttachmentsApi.delete(owner, record.id);
    expect(apiClient.delete).toHaveBeenCalledWith(path + "/" + record.id);
    await storageUsageApi.get();
    expect(apiClient.get).toHaveBeenCalledWith("/api/vault/storage-usage");
  },
);
it("separates encrypted board writes from version snapshots", async () => {
  vi.clearAllMocks();
  const vault = await generateAesKey(),
    board = createStandaloneKanbanBoard(secret);
  const id = board.boardId,
    versionId = crypto.randomUUID(),
    base = "/api/kanban/" + id;
  const wrapped = await wrapBoardKey(user, id, await generateAesKey(), vault);
  const data = await encryptKanbanBoard(user, id, board, wrapped, vault);
  const version = await encryptKanbanVersion(
    user,
    versionId,
    board,
    wrapped,
    vault,
  );
  await kanbanApi.list({ scope: "standalone" });
  await kanbanApi.get(id);
  await kanbanApi.create({ ...data, noteId: null });
  await kanbanApi.update(id, data);
  await kanbanApi.createVersion(id, version);
  await kanbanApi.listVersions(id);
  await kanbanApi.getVersion(id, versionId);
  await kanbanApi.delete(id);
  expect(vi.mocked(apiClient.get).mock.calls).toEqual([
    ["/api/kanban?scope=standalone"],
    [base],
    [base + "/versions"],
    [base + "/versions/" + versionId],
  ]);
  expect(apiClient.post).toHaveBeenCalledWith("/api/kanban", {
    ...data,
    noteId: null,
  });
  expect(apiClient.post).toHaveBeenCalledWith(base + "/versions", version);
  expect(apiClient.put).toHaveBeenCalledWith(base, data);
  expect(apiClient.delete).toHaveBeenCalledWith(base);
  for (const method of [apiClient.post, apiClient.put])
    expect(JSON.stringify(vi.mocked(method).mock.calls)).not.toContain(secret);
});
