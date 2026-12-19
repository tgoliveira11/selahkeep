import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendEmail } from "@/server/email/send-email";

const token = "t".repeat(43);
const url = "https://www.selahkeep.com/verify-email?token=" + token;
const message = { to: "owner@example.invalid", subject: "Verify", html: '<a href="' + url + '">Verify</a>', text: url };
const request = vi.fn<typeof fetch>();

describe("central account email", () => {
  beforeEach(() => {
    vi.stubEnv("OUTPOST_CENTRAL_STREAMS", "account");
    vi.stubEnv("OUTPOST_ENCRYPTION_MODE", "ml-kem-768");
    vi.stubEnv("OUTPOST_SERVER_KEY", "sa_" + "a".repeat(32));
    vi.stubEnv("OUTPOST_EVENT_KEY", "b".repeat(32));
    vi.stubEnv("NEXTAUTH_SECRET", " test-pepper ");
    vi.stubGlobal("fetch", request.mockReset());
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("binds repeated token copies to one digest without sending the pepper", async () => {
    const id = "e43a984e-e701-4f47-bf0f-f3a467c03063";
    request.mockResolvedValueOnce(Response.json({ state: "queued", messageId: id, correlationId: id }, { status: 202 }));
    await sendEmail(message);
    const body = String(request.mock.calls[0][1]?.body);
    expect(JSON.parse(body).tokenDigest).toBe(createHash("sha256").update("test-pepper:" + token).digest("hex"));
    expect(body).not.toContain("test-pepper");
  });

  it("rejects conflicting, malformed and unbound links before submission", async () => {
    await expect(sendEmail({ ...message, text: url.replace(token, "x".repeat(43)) })).rejects.toThrow();
    await expect(sendEmail({ ...message, text: url + "x" })).rejects.toThrow();
    vi.stubEnv("NEXTAUTH_SECRET", "");
    await expect(sendEmail(message)).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
  });

  it("requires strict encryption and never retries after a lost receipt", async () => {
    vi.stubEnv("OUTPOST_ENCRYPTION_MODE", "none");
    await expect(sendEmail(message)).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
    vi.stubEnv("OUTPOST_ENCRYPTION_MODE", "ml-kem-768");
    request.mockRejectedValueOnce(Error("lost response"));
    await expect(sendEmail(message)).rejects.toThrow("Central mail submission unavailable");
    expect(request).toHaveBeenCalledOnce();
  });
});
