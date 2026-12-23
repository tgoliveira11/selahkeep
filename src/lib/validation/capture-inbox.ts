import { z } from "zod";

export const recipientFields = z
  .object({
    recipient: z.guid(),
    iv: z.string().regex(/^[A-Za-z0-9_-]{16}$/),
    wrapped: z.string().regex(/^[A-Za-z0-9_-]{2200,2700}$/),
  })
  .strict();
export type RecipientFields = z.infer<typeof recipientFields>;
export const depositSchema = z
  .object({
    recipient: z.guid(),
    id: z.guid(),
    sealed: z
      .string()
      .max(89000)
      .regex(
        /^[A-Za-z0-9_-]{1,320}\.[A-Za-z0-9_-]{512}\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{2,87382}\.[A-Za-z0-9_-]{22}$/,
      ),
  })
  .strict()
  .refine(({ sealed, recipient, id }) => {
    const header = JSON.stringify({
      alg: "RSA-OAEP-256",
      enc: "A256GCM",
      kid: recipient,
      jti: id,
    });
    return (
      sealed.split(".")[0] ===
      btoa(header).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")
    );
  });
export type Deposit = z.infer<typeof depositSchema>;
export type PendingCapture = RecipientFields & Deposit;
