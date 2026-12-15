import "server-only";

import { createOutpost } from "@tgoliveira/outpost";
import { readOutpostEncryption } from "@/lib/outpost-encryption";
import {
  DrizzleApiKeyRepository,
  DrizzleAuditRepository,
  DrizzleConfigOverrideRepository,
  DrizzleOutboxRepository,
  DrizzleSuppressionRepository,
  DrizzleWebhookEventRepository,
} from "@tgoliveira/outpost/drizzle";
import { FakeEmailProvider, ResendEmailProvider, SmtpEmailProvider } from "@tgoliveira/outpost/adapters";
import type { EmailProvider as OutpostTransport } from "@tgoliveira/outpost";
import { outpostDb } from "@/lib/outpost-db";
import {
  buildOutpostEnvConfig,
  getSmtpConfig,
} from "@/lib/env/outpost-from-env";
import { assertEmailDeliveryConfig, getEmailConfig } from "@/modules/email/core/config";
import { createOutpostStartTlsProvider } from "@/modules/email/core/smtp-provider";

function buildOutpostProviders(): OutpostTransport[] {
  const { provider, from } = getEmailConfig();

  assertEmailDeliveryConfig(provider);

  if (provider === "resend") {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    if (!apiKey) throw new Error("RESEND_API_KEY is required when EMAIL_PROVIDER=resend");
    return [new ResendEmailProvider({ apiKey, from })];
  }
  if (provider === "smtp") {
    const smtp = getSmtpConfig();
    if (!smtp.secure && smtp.user && smtp.password) {
      return [createOutpostStartTlsProvider(from, smtp)];
    }
    return [
      new SmtpEmailProvider({
        name: "smtp",
        host: smtp.host,
        port: smtp.port,
        secure: smtp.secure,
        from,
        auth:
          smtp.user && smtp.password
            ? { user: smtp.user, pass: smtp.password }
            : undefined,
      }),
    ];
  }

  if (provider === "console" && process.env.VERCEL_ENV !== "production") {
    return [new FakeEmailProvider("console")];
  }
  throw new Error("Configure a supported delivery provider for Outpost");
}

let outpostInstance: ReturnType<typeof createOutpost> | null = null;

export function getOutpost() {
  if (!outpostInstance) {
    const config = buildOutpostEnvConfig(process.env);
    if (process.env.VERCEL_ENV === "production" &&
      process.env.OUTPOST_ENCRYPTION_MODE !== "ml-kem-768") {
      throw new Error("Production Outpost account email requires ML-KEM-768 encryption");
    }
    outpostInstance = createOutpost({
      encryption: readOutpostEncryption(process.env),
      repositories: {
        outbox: new DrizzleOutboxRepository(outpostDb),
        suppressions: new DrizzleSuppressionRepository(outpostDb),
        audit: new DrizzleAuditRepository(outpostDb),
        apiKeys: new DrizzleApiKeyRepository(outpostDb),
        webhookEvents: new DrizzleWebhookEventRepository(outpostDb),
      },
      providers: buildOutpostProviders(),
      recipientHmacKey: config.recipientHmacKey,
    });
  }
  return outpostInstance;
}

export function getOutpostConfigOverrideRepository() {
  return new DrizzleConfigOverrideRepository(outpostDb);
}
