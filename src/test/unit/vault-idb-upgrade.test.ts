import { expect, it, vi } from "vitest";
import { openDB } from "idb";
import { purgeTrustedDeviceIdb } from "@/lib/crypto-client/vault-idb-cleanup";
import { listEncryptedNoteDraftKeys } from "@/lib/crypto-client/note-drafts";

vi.mock("idb", () => ({ openDB: vi.fn() }));
it("cleans up obsolete secrets once and preserves encrypted drafts for their owner", async () => {
  const remove = vi.fn(),
    create = vi.fn();
  const stores = Object.assign(
    ["device_secrets", "vault_envelopes", "unrelated"],
    { contains: (name: string) => stores.includes(name) },
  );
  const db = {
    objectStoreNames: stores,
    deleteObjectStore: remove,
    createObjectStore: create,
    getAll: async () => [
      { userId: "a", draftKey: "one" },
      { userId: "b", draftKey: "two" },
    ],
  };
  vi.mocked(openDB).mockImplementation(async (_name, version, callbacks) => {
    expect(version).toBe(4);
    callbacks?.upgrade?.(db as never, 2, 4, {} as never, {} as never);
    return db as never;
  });
  await purgeTrustedDeviceIdb();
  expect(openDB).not.toHaveBeenCalled();
  vi.stubGlobal("indexedDB", {});
  try {
    await Promise.all([purgeTrustedDeviceIdb(), purgeTrustedDeviceIdb()]);
    expect(openDB).toHaveBeenCalledTimes(1);
    expect(remove.mock.calls).toEqual([
      ["device_secrets"],
      ["vault_envelopes"],
    ]);
    expect(create).toHaveBeenCalledWith("encrypted_note_drafts", {
      keyPath: ["userId", "draftKey"],
    });
    remove.mockClear();
    create.mockClear();
    expect(await listEncryptedNoteDraftKeys("a")).toEqual(["one"]);
    expect(await listEncryptedNoteDraftKeys("b")).toEqual(["two"]);
    expect(remove.mock.calls).toEqual([
      ["device_secrets"],
      ["vault_envelopes"],
    ]);
    expect(create).toHaveBeenCalledWith("encrypted_note_drafts", {
      keyPath: ["userId", "draftKey"],
    });
  } finally {
    vi.unstubAllGlobals();
  }
});
