import { describe, it, expect, vi, beforeEach } from "vitest";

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

import { createOutpostStartTlsProvider, createSmtpTransport } from "@/modules/email/core/smtp-provider";

describe("smtp provider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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

});
