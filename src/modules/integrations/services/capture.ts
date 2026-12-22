import "server-only";
import type { SecureAuthDbClient } from "@/lib/secure-auth-db";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { db, type DbClient } from "@/lib/db";
import { runInTransaction } from "@/lib/db/transaction";
import { secureAuth } from "@/lib/secure-auth";
import { auditRepository } from "@/modules/audit/repositories/audit-repository";
import { captureRepository } from "../repositories/capture";
import { captureDigest, type CaptureBundle } from "@/lib/validation/capture";
import {
  assertNoteCreateAad,
  assertNoteVersionAad,
  assertVaultIndexAad,
} from "@/server/policies/aad-validation";

const policy = {
  audience: "selahkeep-capture",
  scope: "selahkeep:capture:submit",
};
async function keys(tx: DbClient) {
  const { apiKeyService } = await secureAuth.getServices();
  if (!apiKeyService.isEnabled()) throw new Error("Personal keys unavailable");
  // Both schemas use the same Postgres client. Keep the caller's transaction
  // for key locking and saving, even though the app overrides the passkey table.
  return apiKeyService.personal(tx as unknown as SecureAuthDbClient, policy);
}
const secret = () => randomBytes(32).toString("base64url");
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");

export const captureService = {
  async list(owner: string) {
    const rows = await (await keys(db)).list(owner);
    return { keys: rows.map(({ keyId, expiresAt }) => ({ keyId, expiresAt })) };
  },
  async pair(owner: string, replace?: string) {
    const code = secret();
    await runInTransaction(async (tx) => {
      const personal = await keys(tx);
      if (replace) await personal.lock(owner, replace);
      await captureRepository(tx).issue({
        kind: "pair",
        id: randomUUID(),
        ownerId: owner,
        keyId: replace,
        verifier: hash(code),
      });
      await auditRepository.record(
        "capture_pair_requested",
        owner,
        undefined,
        tx,
      );
    });
    return { code };
  },
  redeem(code: string) {
    return runInTransaction(async (tx) => {
      const repo = captureRepository(tx);
      const row = await repo.claim("pair", hash(code));
      const personal = await keys(tx);
      await repo.consume(row.id);
      if (row.keyId && !(await personal.revoke(row.ownerId, row.keyId)).length)
        throw new Error("Revoked");
      const key = await personal.issue(row.ownerId);
      await auditRepository.record(
        row.keyId ? "capture_key_rotated" : "capture_key_issued",
        row.ownerId,
        undefined,
        tx,
      );
      return { ...key, ownerId: row.ownerId };
    });
  },
  revoke(owner: string, keyId: string) {
    return runInTransaction(async (tx) => {
      if (!(await (await keys(tx)).revoke(owner, keyId)).length)
        throw new Error("Invalid key");
      await auditRepository.record("capture_key_revoked", owner, undefined, tx);
      return { revoked: true };
    });
  },
  async authorize(raw: string, id: string, digest: string) {
    const principal = await (await keys(db)).verify(raw);
    if (!principal) throw new Error("Invalid key");
    const ticket = secret();
    await runInTransaction(async (tx) => {
      await (await keys(tx)).lock(principal.ownerId, principal.keyId);
      await captureRepository(tx).issue({
        kind: "save",
        id,
        ...principal,
        verifier: hash(ticket),
        digest,
      });
    });
    return { ticket };
  },
  async commit(owner: string, ticket: string, bundle: CaptureBundle) {
    const { note, version, index } = bundle;
    assertNoteCreateAad(owner, note.id, note);
    assertNoteVersionAad(owner, note.id, version.id, version);
    assertVaultIndexAad(owner, index);
    for (const data of [note, version]) {
      for (const field of [
        data.encryptedBody,
        data.encryptedMetadata,
        data.encryptedWrappedNoteKey,
      ]) {
        if (JSON.stringify(field).length > 100000)
          throw new Error("Oversized payload");
      }
    }
    if (
      (await captureDigest(note.encryptedWrappedNoteKey)) !==
      (await captureDigest(version.encryptedWrappedNoteKey))
    )
      throw new Error("Key mismatch");
    const digest = await captureDigest(bundle);
    return runInTransaction(async (tx) => {
      const repo = captureRepository(tx);
      const row = await repo.claim("save", hash(ticket));
      if (
        !row.keyId ||
        row.ownerId !== owner ||
        row.id !== note.id ||
        row.digest !== digest
      )
        throw new Error("Invalid capture");
      await (await keys(tx)).lock(owner, row.keyId);
      if (!row.consumedAt) {
        await repo.consume(row.id);
        await repo.save(owner, bundle);
        await auditRepository.record("capture_saved", owner, undefined, tx);
      }
      return { saved: true };
    });
  },
};
