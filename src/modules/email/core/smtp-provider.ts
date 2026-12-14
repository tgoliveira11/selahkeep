import nodemailer from "nodemailer";
import { ProviderError, WebhookVerificationError, type EmailProvider } from "@tgoliveira/outpost";
import type { Transporter } from "nodemailer";
import { getSmtpConfig, type SmtpConfig } from "./config";
import { safeLogger } from "@/lib/logger";
import type { SendEmailInput } from "./send-email";

let cachedTransport: Transporter | null = null;

export function resetSmtpTransportCache(): void {
  cachedTransport = null;
}

export function createSmtpTransport(config: SmtpConfig = getSmtpConfig()): Transporter {
  const auth =
    config.user && config.password ? { user: config.user, pass: config.password } : undefined;

  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    ...(auth && !config.secure ? { requireTLS: true } : {}),
    auth,
  });
}

/** Outpost's built-in SMTP adapter handles implicit TLS. Preserve authenticated STARTTLS on port 587. */
export function createOutpostStartTlsProvider(from: string, config: SmtpConfig): EmailProvider {
  let transport: Transporter | undefined;

  return {
    name: "smtp",
    async send(message) {
      transport ??= createSmtpTransport(config);
      try {
        const info = await transport.sendMail({
          from,
          to: message.to,
          subject: message.subject,
          html: message.body.html,
          text: message.body.text,
          headers: message.headers,
        });
        return { providerMessageId: String(info.messageId) };
      } catch (error) {
        const responseCode = (error as { responseCode?: number } | null)?.responseCode;
        if (typeof responseCode === "number" && responseCode >= 500) {
          throw ProviderError.permanent("SMTP server rejected the message", {
            providerCode: String(responseCode),
          });
        }
        throw ProviderError.transient("SMTP delivery failed");
      }
    },
    async verifyWebhook() {
      throw new WebhookVerificationError("SMTP transport has no webhooks");
    },
  };
}

function getOrCreateTransport(): Transporter {
  if (!cachedTransport) {
    cachedTransport = createSmtpTransport();
  }
  return cachedTransport;
}

export async function sendSmtpEmail(
  from: string,
  input: SendEmailInput,
  transport?: Transporter
): Promise<void> {
  const transporter = transport ?? getOrCreateTransport();
  await transporter.sendMail({
    from,
    to: input.to,
    subject: input.subject,
    text: input.text,
    html: input.html,
  });

  safeLogger.info("Email sent via SMTP", {
    toDomain: input.to.split("@")[1] ?? "unknown",
    subject: input.subject,
  });
}
