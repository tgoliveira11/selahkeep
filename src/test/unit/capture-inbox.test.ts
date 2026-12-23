import { expect, it } from "vitest";
import { CompactEncrypt, importSPKI } from "jose";
import { generateAesKey } from "@/lib/crypto-client/aes-gcm";
import {
  makeRecipient,
  openDeposit,
  prepareDeposit,
} from "@/lib/crypto-client/capture-inbox";
import { depositSchema } from "@/lib/validation/capture-inbox";

it("opens an offline deposit only with the same vault, owner, recipient and note ID", async () => {
  const owner = crypto.randomUUID(),
    id = crypto.randomUUID(),
    key = await generateAesKey();
  const { spki, ...fields } = await makeRecipient(owner, key, () => {});
  const publicKey = await importSPKI(
    "-----BEGIN PUBLIC KEY-----\n" +
      Buffer.from(spki, "base64url").toString("base64") +
      "\n-----END PUBLIC KEY-----",
    "RSA-OAEP-256",
  );
  const sample = "SENTINEL-PRIVATE-LETTER-DO-NOT-STORE-PLAINTEXT-12345";
  const sealed = await new CompactEncrypt(new TextEncoder().encode(sample))
    .setProtectedHeader({
      alg: "RSA-OAEP-256",
      enc: "A256GCM",
      kid: fields.recipient,
      jti: id,
    })
    .encrypt(publicKey);
  const item = { ...fields, id, sealed };
  const check = () => {};
  expect(JSON.stringify(item)).not.toContain(sample);
  expect(await openDeposit(owner, item, key, check)).toEqual(sample);
  await expect(
    openDeposit(crypto.randomUUID(), item, key, check),
  ).rejects.toThrow();
  await expect(
    openDeposit(owner, item, await generateAesKey(), check),
  ).rejects.toThrow();
  for (const changed of [
    { recipient: crypto.randomUUID() },
    { id: crypto.randomUUID() },
    { sealed: sealed.slice(0, -4) + "AAAA" },
    { wrapped: "invalid" },
  ]) {
    await expect(
      openDeposit(owner, { ...item, ...changed }, key, check),
    ).rejects.toThrow();
  }
  await expect(
    openDeposit(owner, item, key, () => {
      throw Error("locked");
    }),
  ).rejects.toThrow("locked");
  expect(depositSchema.safeParse({ ...item, body: sample }).success).toBe(
    false,
  );
  const { bundle } = await prepareDeposit(owner, item, null, key, check);
  expect(bundle.note.id).toBe(id);
  expect(JSON.stringify(bundle)).not.toContain(sample);
}, 20000);
