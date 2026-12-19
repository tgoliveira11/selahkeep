import { submitCentralMail, usesCentralMail } from "@/lib/central-mail";
import { createHmac } from "node:crypto";
import { buildOutpostEnvConfig } from "@/lib/env/outpost-from-env";
import { getOutpost } from "@/lib/outpost";
import { safeLogger } from "@/lib/logger";

export type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export async function sendEmail(input: SendEmailInput): Promise<void> {
  if (process.env.NODE_ENV === "production" &&
    process.env.OUTPOST_ENCRYPTION_MODE !== "ml-kem-768") {
    throw new Error("Production account email requires strict Outpost encryption");
  }
  if (usesCentralMail("account", input.to)) return submitCentralMail("account", input);
  const { recipientHmacKey } = buildOutpostEnvConfig();
  const idempotencyKey = createHmac("sha256", recipientHmacKey)
    .update(JSON.stringify([input.to, input.subject, input.text, input.html]))
    .digest("hex");
  const outpost = getOutpost();
  const message = await outpost.send({ ...input, idempotencyKey: `account:${idempotencyKey}` });

  if (message.state === "queued") {
    try {
      await outpost.tickSend();
    } catch {
      // The durable queue remains available for the scheduled worker.
      safeLogger.warn("Outpost account email worker did not complete");
    }
  }
}
