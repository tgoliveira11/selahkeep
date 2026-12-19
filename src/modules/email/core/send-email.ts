import { submitCentralMail } from "@/lib/central-mail";

export type SendEmailInput = { to: string; subject: string; html: string; text: string };

export async function sendEmail(input: SendEmailInput): Promise<void> {
  if (process.env.OUTPOST_ENCRYPTION_MODE !== "ml-kem-768") throw Error("Strict mail encryption required");
  await submitCentralMail("account", input);
}
