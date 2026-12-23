import { recipientFields, depositSchema } from "./capture-inbox";
import { z } from "zod";
import { encryptedPayloadSchema } from "./encrypted-payload";
import { createNoteSchema } from "./notes";

const envelope = encryptedPayloadSchema
  .extend({
    // New capture envelopes only use the existing note and index AAD fields.
    aad: encryptedPayloadSchema.shape.aad
      .pick({
        userId: true,
        resourceId: true,
        field: true,
      })
      .strict(),
    iv: z.string().regex(/^[A-Za-z0-9_-]{16}$/),
    ciphertext: z
      .string()
      .min(22)
      .regex(/^[A-Za-z0-9_-]+$/),
  })
  .strict();
const fields = createNoteSchema
  .extend({
    encryptedBody: envelope,
    encryptedMetadata: envelope,
    encryptedWrappedNoteKey: envelope,
  })
  .strict();
const digest = z.string().regex(/^[a-f0-9]{64}$/);
export const captureBundle = z
  .object({
    note: fields,
    version: fields,
    index: envelope,
    previous: digest,
  })
  .strict();
export type CaptureBundle = z.infer<typeof captureBundle>;
const secret = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const id = z.guid();
export const captureSchemas = {
  pair: z.object({ replace: id.optional() }).strict(),
  enroll: z.object({ digest }).strict(),
  redeem: z.union([
    z.object({ code: secret }).strict(),
    recipientFields.extend({ code: secret }).strict(),
  ]),
  deposit: depositSchema,
  pending: z.object({}).strict(),
  import: z.object({ bundle: captureBundle }).strict(),
  revoke: z.object({ keyId: id }).strict(),
  list: z.object({}).strict(),
  authorize: z.object({ id, digest }).strict(),
  commit: z.object({ ticket: secret, bundle: captureBundle }).strict(),
};

// Only validated encrypted objects, strings, numbers, null and arrays enter this digest.
// Sort object keys because PostgreSQL jsonb does not preserve insertion order.
export async function captureDigest(value: unknown) {
  const json = JSON.stringify(value, (_key, item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(
          Object.keys(item)
            .sort()
            .map((key) => [key, item[key]]),
        )
      : item,
  );
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode("capture-v1\n" + json),
  );
  return Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
