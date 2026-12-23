import { userRepository } from "@/server/repositories/user-repository";
import { captureDigest } from "@/lib/validation/capture";
import {
  makeRecipient,
  prepareDeposit,
} from "@/lib/crypto-client/capture-inbox";
import { CompactEncrypt } from "jose";
import { it, vi, expect } from "vitest";
import { captureService } from "@/modules/integrations/services/capture";
import { getPostgresClient } from "@/lib/db/postgres-client";
import { prepareCapture } from "@/lib/crypto-client/capture";
import { generateAesKey } from "@/lib/crypto-client/aes-gcm";
import { decryptNote } from "@/lib/crypto-client/notes";
import { decryptVaultIndex } from "@/lib/crypto-client/vault-index";
import { secureAuth } from "@/lib/secure-auth";

vi.unmock("@/lib/db/transaction");

// Explicit disposable database only. Never run against a developer or deployment database.
it.skipIf(process.env.CAPTURE_DATABASE_TEST !== "1")(
  "persists exactly once and serializes revocation with real PostgreSQL",
  async () => {
    const url = new URL(process.env.DATABASE_URL!);
    if (url.hostname !== "127.0.0.1" || url.pathname !== "/capture_test")
      throw new Error("Isolated DB required");
    vi.stubEnv("AUTH_API_KEYS_ENABLED", "true");
    const sql = getPostgresClient();
    const owner = crypto.randomUUID();
    const other = crypto.randomUUID();
    const key = await generateAesKey();
    const body = "Synthetic QA — α 🌱";
    await sql`insert into users(id,email,auth_provider) values (${owner},${owner + "@example.test"},'credentials')`;
    await sql`insert into user_vaults(user_id,vault_version) values (${owner},'v1')`;
    const { code } = await captureService.pair(owner);
    const paired = await captureService.redeem(code);
    await expect(captureService.redeem(code)).rejects.toThrow();
    const services = await secureAuth.getServices();
    expect(await services.apiKeyService.validateKey(paired.rawKey)).toBeNull();
    expect((await captureService.list(other)).keys).toHaveLength(0);
    expect((await captureService.list(owner)).keys).toHaveLength(1);
    const id = crypto.randomUUID();
    const { bundle, digest } = await prepareCapture(
      owner,
      id,
      "Synthetic",
      body,
      null,
      key,
      () => {},
    );
    const { ticket } = await captureService.authorize(
      paired.rawKey,
      id,
      digest,
    );
    await expect(
      captureService.commit(other, ticket, bundle),
    ).rejects.toThrow();
    await expect(
      captureService.commit(owner, ticket, {
        ...bundle,
        previous: "0".repeat(64),
      }),
    ).rejects.toThrow();
    await Promise.all(
      [1, 2].map(() => captureService.commit(owner, ticket, bundle)),
    );
    const [saved] =
      await sql`select n.encrypted_metadata, n.encrypted_body, n.encrypted_wrapped_note_key,
    v.encrypted_vault_index from notes n join user_vaults v on n.vault_id=v.id where n.id=${id}`;
    expect(JSON.stringify(saved).includes(body)).toBe(false);
    expect(
      (
        await decryptNote(
          saved.encrypted_metadata,
          saved.encrypted_body,
          saved.encrypted_wrapped_note_key,
          key,
        )
      ).body === body,
    ).toBe(true);
    expect(
      (await decryptVaultIndex(saved.encrypted_vault_index, owner, key))
        .entries[0].id,
    ).toBe(id);
    expect(
      await sql`select id from note_versions where note_id=${id}`,
    ).toHaveLength(1);
    const stale = await prepareCapture(
      owner,
      crypto.randomUUID(),
      "Stale",
      body,
      null,
      key,
      () => {},
    );
    const second = await captureService.authorize(
      paired.rawKey,
      stale.bundle.note.id,
      stale.digest,
    );
    await expect(
      captureService.commit(owner, second.ticket, stale.bundle),
    ).rejects.toThrow("Index changed");
    expect(
      await sql`select id from notes where id=${stale.bundle.note.id}`,
    ).toHaveLength(0);
    await expect(captureService.revoke(other, paired.keyId)).rejects.toThrow();
    const rotated = await captureService.redeem(
      (await captureService.pair(owner, paired.keyId)).code,
    );
    await expect(
      captureService.authorize(paired.rawKey, crypto.randomUUID(), digest),
    ).rejects.toThrow();
    await expect(
      captureService.commit(owner, second.ticket, stale.bundle),
    ).rejects.toThrow("Inactive key");
    const fresh = await prepareCapture(
      owner,
      crypto.randomUUID(),
      "Expiry",
      body,
      saved.encrypted_vault_index,
      key,
      () => {},
    );
    const last = await captureService.authorize(
      rotated.rawKey,
      fresh.bundle.note.id,
      fresh.digest,
    );
    await sql`update capture_operations set expires_at = now() - interval '1 minute' where id = ${fresh.bundle.note.id}`;
    await expect(
      captureService.commit(owner, last.ticket, fresh.bundle),
    ).rejects.toThrow("Expired operation");
    await sql`update api_keys set expires_at = now() - interval '1 minute' where id = ${rotated.keyId}`;
    await expect(
      captureService.authorize(rotated.rawKey, crypto.randomUUID(), digest),
    ).rejects.toThrow("Invalid key");
    await expect(
      captureService.commit(owner, last.ticket, fresh.bundle),
    ).rejects.toThrow("Inactive key");
    expect(
      await sql`select id from notes where id=${fresh.bundle.note.id}`,
    ).toHaveLength(0);
    await captureService.revoke(owner, rotated.keyId);
    expect((await captureService.list(owner)).keys).toHaveLength(0);
    const { spki, ...fields } = await makeRecipient(owner, key, () => {});
    const enrollment = await captureService.pair(
      owner,
      undefined,
      await captureDigest(fields),
    );
    await expect(captureService.redeem(enrollment.code)).rejects.toThrow();
    const mailbox = await captureService.redeem(enrollment.code, fields);
    expect((await userRepository.findById(owner, true))?.hasCaptureInbox).toBe(
      true,
    );
    const pub = await crypto.subtle.importKey(
      "spki",
      Buffer.from(spki, "base64url"),
      { name: "RSA-OAEP", hash: "SHA-256" },
      false,
      ["encrypt"],
    );
    const recipient = fields.recipient;
    const itemId = crypto.randomUUID();
    const sealed = await new CompactEncrypt(new TextEncoder().encode(body))
      .setProtectedHeader({
        alg: "RSA-OAEP-256",
        enc: "A256GCM",
        kid: recipient,
        jti: itemId,
      })
      .encrypt(pub);
    const item = { recipient, id: itemId, sealed };
    await expect(
      captureService.deposit(mailbox.rawKey, { ...item, recipient: other }),
    ).rejects.toThrow();
    expect(await captureService.deposit(mailbox.rawKey, item)).toEqual({
      stored: "yes",
    });
    await expect(
      captureService.deposit(mailbox.rawKey, item),
    ).rejects.toThrow();
    expect((await captureService.pending(other)).item).toBeNull();
    await captureService.revoke(owner, mailbox.keyId);
    await expect(
      captureService.deposit(mailbox.rawKey, { ...item, id: other }),
    ).rejects.toThrow();
    const pending = (await captureService.pending(owner)).item!;
    expect(pending.sealed).toEqual(sealed);
    const opened = await prepareDeposit(
      owner,
      { ...pending, sealed: pending.sealed! },
      saved.encrypted_vault_index,
      key,
      () => {},
    );
    await expect(captureService.import(other, opened.bundle)).rejects.toThrow();
    await expect(
      captureService.import(owner, {
        ...opened.bundle,
        previous: "0".repeat(64),
      }),
    ).rejects.toThrow();
    expect((await captureService.pending(owner)).item?.id).toBe(itemId);
    const results = await Promise.allSettled(
      [1, 2].map(() => captureService.import(owner, opened.bundle)),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await captureService.pending(owner)).item).toBeNull();
    expect(await sql`select id from notes where id=${itemId}`).toHaveLength(1);
    vi.unstubAllEnvs();
  },
  20000,
);
