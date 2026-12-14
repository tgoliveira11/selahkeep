import { ML_KEM_768_SUITE, type OutpostOptions } from "@tgoliveira/outpost";
import {
  assertMlKem768ActiveDecapsulation,
  LegacyAlgorithmOpenEncryptor,
  MlKem768OpenEncryptor,
  MlKem768SealEncryptor,
  NoopEncryptor,
} from "@tgoliveira/outpost/adapters";
import { readEnv } from "@/lib/env/parse";

type Env = Record<string, string | undefined>;

function readDerKey(env: Env, name: string): Buffer {
  const encoded = readEnv(env, name);
  if (!encoded) throw new Error(`${name} is required`);
  const der = Buffer.from(encoded, "base64");
  if (!der.length || der.toString("base64") !== encoded) {
    throw new Error(`${name} must be standard Base64 DER`);
  }
  return der;
}

export function readOutpostEncryption(env: Env): NonNullable<OutpostOptions["encryption"]> {
  const mode = readEnv(env, "OUTPOST_ENCRYPTION_MODE") ?? "none";
  if (mode === "none") return { mode };
  if (mode !== "ml-kem-768" && mode !== "ml-kem-768-transition") {
    throw new Error("Invalid OUTPOST_ENCRYPTION_MODE");
  }

  const activeKeyId = readEnv(env, "OUTPOST_ML_KEM_KEY_ID");
  if (!activeKeyId) throw new Error("OUTPOST_ML_KEM_KEY_ID is required");
  const encapsulationKey = {
    der: readDerKey(env, "OUTPOST_ML_KEM_PUBLIC_KEY"),
    encoding: "spki" as const,
  };
  const decapsulationKeys = [{
    keyId: activeKeyId,
    privateKey: { der: readDerKey(env, "OUTPOST_ML_KEM_PRIVATE_KEY"), encoding: "pkcs8" as const },
  }];
  if (mode === "ml-kem-768") return { mode, activeKeyId, encapsulationKey, decapsulationKeys };
  assertMlKem768ActiveDecapsulation(activeKeyId, encapsulationKey, decapsulationKeys);
  return {
    sealEncryptor: new MlKem768SealEncryptor(encapsulationKey, activeKeyId),
    openEncryptor: new LegacyAlgorithmOpenEncryptor({
      plain: new NoopEncryptor(),
      [ML_KEM_768_SUITE]: new MlKem768OpenEncryptor(decapsulationKeys),
    }),
  };
}
