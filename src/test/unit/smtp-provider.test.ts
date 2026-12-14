import { describe, it, expect, vi, beforeEach } from "vitest";
import { safeLogger } from "@/lib/logger";

const { sendMail, createTransport } = vi.hoisted(() => {
  const sendMail = vi.fn().mockResolvedValue({ messageId: "test-id" });
  const createTransport = vi.fn(() => ({ sendMail }));
  return { sendMail, createTransport };
});

vi.mock("nodemailer", () => ({
  default: {
    createTransport,
  },
}));

vi.mock("@/lib/logger", () => ({
  safeLogger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

import { createOutpostStartTlsProvider } from "@/modules/email/core/smtp-provider";

import {
  createSmtpTransport,
  resetSmtpTransportCache,
  sendSmtpEmail,
} from "@/server/email/smtp-provider";

describe("smtp provider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetSmtpTransportCache();
    vi.stubEnv("SMTP_HOST", "localhost");
    vi.stubEnv("SMTP_PORT", "1025");
    vi.stubEnv("SMTP_SECURE", "false");
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASSWORD;
  });

  it("creates transport with Mailpit settings and no auth", () => {
    createSmtpTransport();
    expect(createTransport).toHaveBeenCalledWith({
      host: "localhost",
      port: 1025,
      secure: false,
      auth: undefined,
    });
  });

  it("creates transport with credentials for remote hosts", () => {
    vi.stubEnv("SMTP_HOST", "smtp-relay.brevo.com");
    vi.stubEnv("SMTP_PORT", "587");
    vi.stubEnv("SMTP_USER", "login");
    vi.stubEnv("SMTP_PASSWORD", "secret");
    createSmtpTransport();
    expect(createTransport).toHaveBeenCalledWith({
      host: "smtp-relay.brevo.com",
      port: 587,
      secure: false,
      requireTLS: true,
      auth: { user: "login", pass: "secret" },
    });
  });

  it("preserves the Outpost receipt and headers over authenticated STARTTLS", async () => {
    const provider = createOutpostStartTlsProvider("noreply@example.com", {
      host: "smtp.example.com", port: 587, secure: false, user: "login", password: "secret",
    });
    const message = {
      id: "outbox-message",
      to: "user@example.com",
      subject: "Verification",
      body: { text: "Check your account" },
      headers: { "X-Outpost-Message-Id": "outbox-message" },
      metadata: {},
    } satisfies Parameters<typeof provider.send>[0];
    await expect(provider.send(message)).resolves.toEqual({ providerMessageId: "test-id" });
    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({ requireTLS: true }));
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ headers: message.headers }));
    sendMail.mockRejectedValueOnce({ responseCode: 550, message: "private SMTP response" });
    await expect(provider.send(message)).rejects.toMatchObject({
      errorClass: "permanent",
      message: "SMTP server rejected the message",
    });
  });

  it("sends mail with expected fields", async () => {
    const transport = { sendMail } as never;
    await sendSmtpEmail(
      "SelahKeep <noreply@localhost>",
      {
        to: "user@example.com",
        subject: "Verify your email",
        html: "<p>link</p>",
        text: "link https://localhost:3001/verify-email?token=opaque",
      },
      transport
    );
    expect(sendMail).toHaveBeenCalledWith({
      from: "SelahKeep <noreply@localhost>",
      to: "user@example.com",
      subject: "Verify your email",
      html: "<p>link</p>",
      text: "link https://localhost:3001/verify-email?token=opaque",
    });
  });

  it("reuses cached transport when no explicit transport is passed", async () => {
    await sendSmtpEmail("noreply@localhost", {
      to: "a@example.com",
      subject: "One",
      html: "<p>1</p>",
      text: "1",
    });
    await sendSmtpEmail("noreply@localhost", {
      to: "b@example.com",
      subject: "Two",
      html: "<p>2</p>",
      text: "2",
    });
    expect(createTransport).toHaveBeenCalledTimes(1);
    expect(sendMail).toHaveBeenCalledTimes(2);
  });

  it("logs only domain and subject, not body or token", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const transport = { sendMail } as never;
    await sendSmtpEmail(
      "noreply@localhost",
      {
        to: "user@example.com",
        subject: "Reset password",
        html: "<p>secret-html</p>",
        text: "secret https://localhost/reset-password?token=raw-token",
      },
      transport
    );
    expect(safeLogger.info).toHaveBeenCalledWith("Email sent via SMTP", {
      toDomain: "example.com",
      subject: "Reset password",
    });
    const logged = JSON.stringify(vi.mocked(safeLogger.info).mock.calls);
    expect(logged).not.toContain("raw-token");
    expect(logged).not.toContain("secret-html");
  });
});
