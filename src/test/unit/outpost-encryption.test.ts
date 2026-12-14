import { generateKeyPairSync, type KeyObject } from "node:crypto";
import { ML_KEM_768_SUITE } from "@tgoliveira/outpost";
import { NoopEncryptor } from "@tgoliveira/outpost/adapters";
import { expect, it } from "vitest";
import { readOutpostEncryption } from "@/lib/outpost-encryption";

it("seals new fields and opens legacy rows during the migration window", async () => {
  const generate = generateKeyPairSync as (algorithm: string) => {
    publicKey: KeyObject;
    privateKey: KeyObject;
  };
  const { publicKey, privateKey } = generate("ml-kem-768");
  const options = readOutpostEncryption({
    OUTPOST_ENCRYPTION_MODE: "ml-kem-768-transition",
    OUTPOST_ML_KEM_KEY_ID: "test",
    OUTPOST_ML_KEM_PUBLIC_KEY: publicKey.export({ format: "der", type: "spki" }).toString("base64"),
    OUTPOST_ML_KEM_PRIVATE_KEY: privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"),
  });
  if (!("sealEncryptor" in options)) throw new Error("Expected transition mode");

  const context = { messageId: "fixture", column: "recipient" as const };
  const newSeal = await options.sealEncryptor.seal("test recipient", context);
  expect(newSeal.alg).toBe(ML_KEM_768_SUITE);
  await expect(options.openEncryptor.open(newSeal, context)).resolves.toBe("test recipient");
  await expect(options.openEncryptor.open(newSeal, { ...context, messageId: "other" })).rejects.toThrow();

  const oldSeal = await new NoopEncryptor().seal("legacy recipient");
  await expect(options.openEncryptor.open(oldSeal, context)).resolves.toBe("legacy recipient");
});

it("rejects incomplete or unknown encryption settings", () => {
  expect(readOutpostEncryption({})).toEqual({ mode: "none" });
  expect(() => readOutpostEncryption({ OUTPOST_ENCRYPTION_MODE: "ml-kem-768" })).toThrow(/KEY_ID/);
  expect(() => readOutpostEncryption({ OUTPOST_ENCRYPTION_MODE: "typo" })).toThrow(/MODE/);
});
