import { compactDecrypt } from "jose";
import {
  base64UrlToBytes as decode,
  bytesToBase64Url as encode,
  stringToBytes,
  toBufferSource as bytes,
} from "./encoding";
import {
  depositSchema,
  recipientFields,
  type PendingCapture,
} from "@/lib/validation/capture-inbox";
import { prepareCapture } from "./capture";
import type { EncryptedPayload } from "@/lib/validation/encrypted-payload";

const rsa = { name: "RSA-OAEP", hash: "SHA-256" };
function protection(owner: string, recipient: string, iv: string) {
  return {
    name: "AES-GCM",
    iv: bytes(decode(iv)),
    additionalData: bytes(
      stringToBytes(JSON.stringify(["selahkeep:inbox:v1", owner, recipient])),
    ),
  };
}
export async function makeRecipient(
  owner: string,
  key: CryptoKey,
  check: () => void,
) {
  check();
  const pair = await crypto.subtle.generateKey(
    { ...rsa, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) },
    true,
    ["encrypt", "decrypt"],
  );
  check();
  const recipient = crypto.randomUUID();
  const iv = encode(crypto.getRandomValues(new Uint8Array(12)));
  const spki = encode(
    new Uint8Array(await crypto.subtle.exportKey("spki", pair.publicKey)),
  );
  check();
  const pkcs8 = new Uint8Array(
    await crypto.subtle.exportKey("pkcs8", pair.privateKey),
  );
  try {
    check();
    const wrapped = encode(
      new Uint8Array(
        await crypto.subtle.encrypt(
          protection(owner, recipient, iv),
          key,
          pkcs8,
        ),
      ),
    );
    check();
    return { spki, ...recipientFields.parse({ recipient, iv, wrapped }) };
  } finally {
    pkcs8.fill(0);
  }
}

export async function openDeposit(
  owner: string,
  item: PendingCapture,
  key: CryptoKey,
  check: () => void,
) {
  check();
  const { id, recipient, sealed } = depositSchema.parse({
    id: item.id,
    recipient: item.recipient,
    sealed: item.sealed,
  });
  const { iv, wrapped } = recipientFields.parse({
    recipient,
    iv: item.iv,
    wrapped: item.wrapped,
  });
  const pkcs8 = await crypto.subtle.decrypt(
    protection(owner, recipient, iv),
    key,
    bytes(decode(wrapped)),
  );
  try {
    check();
    const privateKey = await crypto.subtle.importKey(
      "pkcs8",
      pkcs8,
      rsa,
      false,
      ["decrypt"],
    );
    check();
    const { plaintext } = await compactDecrypt(sealed, privateKey, {
      keyManagementAlgorithms: ["RSA-OAEP-256"],
      contentEncryptionAlgorithms: ["A256GCM"],
    });
    try {
      check();
      const body = new TextDecoder("utf-8", { fatal: true }).decode(plaintext);
      if (
        !body.trim() ||
        body.includes("\0") ||
        [...body].length > 32000 ||
        plaintext.length > 65536
      )
        throw new Error("Invalid capture");
      return body;
    } finally {
      plaintext.fill(0);
    }
  } finally {
    new Uint8Array(pkcs8).fill(0);
  }
}

export async function prepareDeposit(
  owner: string,
  item: PendingCapture,
  index: EncryptedPayload | null,
  key: CryptoKey,
  check: () => void,
) {
  const body = await openDeposit(owner, item, key, check);
  check();
  const title =
    [...body.trim().split(/\r?\n/, 1)[0]].slice(0, 90).join("") || "AI Capture";
  return prepareCapture(owner, item.id, title, body, index, key, check);
}
