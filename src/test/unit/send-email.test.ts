import { generateKeyPairSync, type KeyObject } from "node:crypto";
import { createOutpost, ML_KEM_768_SUITE } from "@tgoliveira/outpost";
import { FakeEmailProvider } from "@tgoliveira/outpost/adapters";
import { inMemoryRepositories } from "@tgoliveira/outpost/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendEmail } from "@/server/email/send-email";

const { send, tickSend } = vi.hoisted(() => ({ send: vi.fn(), tickSend: vi.fn() }));
vi.mock("@/lib/outpost", () => ({ getOutpost: () => ({ send, tickSend }) }));
vi.mock("@/lib/logger", () => ({ safeLogger: { warn: vi.fn() } }));

const message = {
  to: "qa@example.com",
  subject: "Verify your account",
  html: "<p>Verify</p>",
  text: "https://selahkeep.com/verify-email?token=local-test-token",
};

describe("account email via Outpost", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    send.mockResolvedValue({ state: "queued" });
    tickSend.mockResolvedValue({});
  });
  afterEach(() => vi.unstubAllEnvs());

  it("persists the email before invoking the worker and dedupes identical submissions", async () => {
    await sendEmail(message);
    await sendEmail(message);
    expect(send).toHaveBeenCalledWith({ ...message, idempotencyKey: expect.stringMatching(/^account:[a-f0-9]{64}$/) });
    expect(send.mock.calls[0]).toEqual(send.mock.calls[1]);
    expect(send.mock.invocationCallOrder[0]).toBeLessThan(tickSend.mock.invocationCallOrder[0]!);
  });

  it("leaves a durably queued message available for retries if the worker fails", async () => {
    tickSend.mockRejectedValueOnce(new Error("temporary"));
    await expect(sendEmail(message)).resolves.toBeUndefined();
    expect(send).toHaveBeenCalledOnce();
  });

  it("seals recipient and link before the Outpost worker sends them", async () => {
    const generate = generateKeyPairSync as (algorithm: string) => {
      publicKey: KeyObject;
      privateKey: KeyObject;
    };
    const { publicKey, privateKey } = generate("ml-kem-768");
    const repositories = inMemoryRepositories();
    const provider = new FakeEmailProvider();
    const outpost = createOutpost({
      repositories,
      providers: [provider],
      recipientHmacKey: "isolated-test-recipient-key",
      encryption: {
        mode: "ml-kem-768",
        activeKeyId: "qa",
        encapsulationKey: { der: publicKey.export({ format: "der", type: "spki" }), encoding: "spki" },
        decapsulationKeys: [{ keyId: "qa", privateKey: {
          der: privateKey.export({ format: "der", type: "pkcs8" }), encoding: "pkcs8",
        } }],
      },
    });
    send.mockImplementation(async input => {
      const queued = await outpost.send(input);
      const row = await repositories.outbox.findById(queued.id);
      expect(row?.recipientSealed.alg).toBe(ML_KEM_768_SUITE);
      expect(row?.bodySealed.alg).toBe(ML_KEM_768_SUITE);
      expect(JSON.stringify(row)).not.toContain("local-test-token");
      expect(JSON.stringify(row)).not.toContain(message.to);
      expect(provider.sent).toHaveLength(0);
      return queued;
    });
    tickSend.mockImplementation(() => outpost.tickSend());

    await sendEmail(message);
    expect(provider.sent).toHaveLength(1);
  });

  it("never falls back to local send after an uncertain central response", async () => {
    vi.stubEnv("OUTPOST_CENTRAL_STREAMS", "account");
    vi.stubEnv("OUTPOST_SERVER_KEY", "sa_" + "a".repeat(32));
    vi.stubEnv("OUTPOST_EVENT_KEY", "b".repeat(32));
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(Error("lost response")));
    try {
      await expect(sendEmail(message)).rejects.toThrow("Central mail submission unavailable");
      expect(send).not.toHaveBeenCalled();
      expect(tickSend).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("keeps links local and limits central submission to owner notices before any attempt", async () => {
    vi.stubEnv("OUTPOST_CENTRAL_STREAMS", "account-canary");
    vi.stubEnv("OUTPOST_ACCOUNT_CANARY", message.to);
    vi.stubEnv("OUTPOST_SERVER_KEY", "sa_" + "a".repeat(32));
    vi.stubEnv("OUTPOST_EVENT_KEY", "b".repeat(32));
    const request = vi.fn().mockRejectedValue(new Error("lost receipt"));
    vi.stubGlobal("fetch", request);
    const notice = { ...message, subject: "New sign-in to SelahKeep", html: "<p>Sign-in detected</p>", text: "Sign-in detected" };
    try {
      const local = [
        message,
        { ...notice, subject: "Sign in to SelahKeep" },
        { ...notice, subject: "Reset your password — SelahKeep" },
        { ...notice, to: "other@example.com" },
        { ...notice, html: '<a href="https://www.selahkeep.com/">Action</a>' },
        { ...notice, html: "<p>https&#58;&#47;&#47;example.invalid</p>" },
        { ...notice, text: "https%3A%2F%2Fexample.invalid" },
        { ...notice, text: message.text },
      ];
      for (const item of local) await sendEmail(item);
      expect(request).not.toHaveBeenCalled();
      await expect(sendEmail(notice)).rejects.toThrow("Central mail submission unavailable");
      expect(request).toHaveBeenCalledOnce();
      expect(send).toHaveBeenCalledTimes(local.length);
      expect(tickSend).toHaveBeenCalledTimes(local.length);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("refuses plaintext production enqueue", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("OUTPOST_ENCRYPTION_MODE", "none");
    await expect(sendEmail(message)).rejects.toThrow("requires strict Outpost encryption");
    expect(send).not.toHaveBeenCalled();
  });
});
