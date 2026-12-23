import { expect, it, vi } from "vitest";
import { captureService } from "@/modules/integrations/services/capture";
import { prepareCapture } from "@/lib/crypto-client/capture";
import { generateAesKey } from "@/lib/crypto-client/aes-gcm";

vi.mock("@/modules/integrations/repositories/inbox", () => ({
  inboxRepository: () => ({ recipientKeys: async () => new Set() }),
}));

const { repo, personal, enabled, audit } = vi.hoisted(() => ({
  repo: { issue: vi.fn(), consume: vi.fn(), claim: vi.fn(), save: vi.fn() },
  personal: {
    list: vi.fn(),
    verify: vi.fn(),
    lock: vi.fn(),
    issue: vi.fn(),
    revoke: vi.fn(),
  },
  enabled: vi.fn(() => true),
  audit: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/secure-auth", () => ({
  secureAuth: {
    getServices: async () => ({
      apiKeyService: { isEnabled: enabled, personal: () => personal },
    }),
  },
}));
vi.mock("@/modules/integrations/repositories/capture", () => ({
  captureRepository: () => repo,
}));
vi.mock("@/modules/audit/repositories/audit-repository", () => ({
  auditRepository: { record: audit },
}));

it("binds rotation and revocation to an active owner without exposing stored credentials", async () => {
  const owner = crypto.randomUUID(),
    keyId = crypto.randomUUID();
  enabled.mockReturnValueOnce(false);
  await expect(captureService.list(owner)).rejects.toThrow("unavailable");
  personal.list.mockResolvedValueOnce([
    { keyId, expiresAt: 1, hash: "hidden" },
  ]);
  expect(await captureService.list(owner)).toEqual({
    keys: [{ keyId, expiresAt: 1 }],
  });
  const { code } = await captureService.pair(owner, keyId);
  expect(personal.lock).toHaveBeenCalledWith(owner, keyId);
  const row = repo.issue.mock.calls[0][0];
  expect(row.verifier).not.toEqual(code);
  repo.claim.mockResolvedValue(row);
  personal.revoke.mockResolvedValueOnce([]);
  await expect(captureService.redeem(code)).rejects.toThrow("Revoked");
  expect(personal.issue).not.toHaveBeenCalled();
  personal.revoke.mockResolvedValue([{}]);
  personal.issue.mockResolvedValue({ keyId: "new" });
  expect(await captureService.redeem(code)).toEqual({
    keyId: "new",
    ownerId: owner,
  });
  expect(personal.revoke).toHaveBeenCalledWith(owner, keyId);
  expect(await captureService.revoke(owner, keyId)).toEqual({ revoked: true });
  personal.revoke.mockResolvedValueOnce([]);
  await expect(captureService.revoke(owner, keyId)).rejects.toThrow(
    "Invalid key",
  );
});

it("checks the final encrypted digest and revalidates the key immediately before consumption", async () => {
  const ownerId = crypto.randomUUID(),
    keyId = crypto.randomUUID(),
    id = crypto.randomUUID();
  const { bundle, digest } = await prepareCapture(
    ownerId,
    id,
    "Example",
    "Fixture",
    null,
    await generateAesKey(),
    () => {},
  );
  personal.verify
    .mockResolvedValueOnce(null)
    .mockResolvedValue({ ownerId, keyId });
  await expect(captureService.authorize("invalid", id, digest)).rejects.toThrow(
    "Invalid key",
  );
  const { ticket } = await captureService.authorize("fixture", id, digest);
  const row = repo.issue.mock.calls.at(-1)![0];
  expect(row.verifier).not.toEqual(ticket);
  repo.claim.mockResolvedValue(row);
  await expect(
    captureService.commit(ownerId, ticket, {
      ...bundle,
      previous: "0".repeat(64),
    }),
  ).rejects.toThrow("Invalid capture");
  personal.lock.mockRejectedValueOnce(new Error("Revoked"));
  await expect(captureService.commit(ownerId, ticket, bundle)).rejects.toThrow(
    "Revoked",
  );
  expect(repo.save).not.toHaveBeenCalled();
  await captureService.commit(ownerId, ticket, bundle);
  expect(repo.save).toHaveBeenCalledWith(ownerId, bundle);
  repo.claim.mockResolvedValueOnce({ ...row, consumedAt: new Date() });
  expect(await captureService.commit(ownerId, ticket, bundle)).toEqual({
    saved: true,
  });
  expect(repo.save).toHaveBeenCalledTimes(1);
});
