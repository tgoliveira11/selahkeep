// Client-side encryption. Only the native process can use the device credential.
import { CompactEncrypt } from "jose";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline";
import { randomUUID } from "node:crypto";

export async function sealResponse({ recipient, spki }, text) {
  const key = await crypto.subtle.importKey(
    "spki",
    Buffer.from(spki, "base64url"),
    { name: "RSA-OAEP", hash: "SHA-256" },
    false,
    ["encrypt"],
  );
  if (
    key.algorithm.modulusLength !== 3072 ||
    !/^[a-f0-9-]{36}$/i.test(recipient)
  )
    throw Error("Invalid recipient");
  const id = randomUUID();
  const sealed = await new CompactEncrypt(new TextEncoder().encode(text))
    .setProtectedHeader({
      alg: "RSA-OAEP-256",
      enc: "A256GCM",
      kid: recipient,
      jti: id,
    })
    .encrypt(key);
  return { recipient, id, sealed };
}

export async function deposit(text) {
  const child = spawn(
    fileURLToPath(new URL("./dist/capture-host", import.meta.url)),
    ["--deposit"],
    {
      stdio: ["pipe", "pipe", "ignore"],
      env: {},
      timeout: 25000,
    },
  );
  child.on("error", () => {});
  child.stdin.on("error", () => {});
  const lines = createInterface({ input: child.stdout });
  try {
    const it = lines[Symbol.asyncIterator]();
    const first = (await it.next()).value;
    if (first === "manual") return "manual";
    const message = await sealResponse(JSON.parse(first), text);
    child.stdin.end(JSON.stringify(message) + "\n");
    return (await it.next()).value === "stored" ? "stored" : "not_completed";
  } catch {
    return "not_completed";
  } finally {
    lines.close();
    child.kill();
  }
}
