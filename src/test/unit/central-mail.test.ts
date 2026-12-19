import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { submitCentralMail, usesCentralMail } from "@/lib/central-mail";

const input = { to: "person@example.invalid", subject: "Notice", html: "<p>hello</p>" };
const id = "e43a984e-e701-4f47-bf0f-f3a467c03063";
const headers = { messageId: id, correlationId: id };
const request = vi.fn<typeof fetch>();

describe("central mail", () => {
  beforeEach(() => {
    request.mockReset();
    vi.stubGlobal("fetch", request);
    vi.stubEnv("OUTPOST_CENTRAL_STREAMS", "account");
    vi.stubEnv("OUTPOST_SERVER_KEY", "sa_" + "a".repeat(32));
    vi.stubEnv("OUTPOST_EVENT_KEY", "b".repeat(32));
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("isolates account canaries and rejects ambiguous cutover settings", async () => {
    const notice = { ...input, subject: "New sign-in to SelahKeep", text: "Notice" };
    vi.stubEnv("OUTPOST_CENTRAL_STREAMS", "account-canary");
    vi.stubEnv("OUTPOST_ACCOUNT_CANARY", "");
    expect(() => usesCentralMail("account", notice)).toThrow();
    vi.stubEnv("OUTPOST_ACCOUNT_CANARY", input.to);
    expect(usesCentralMail("account", { ...notice, to: input.to.toUpperCase() })).toBe(true);
    expect(usesCentralMail("account", { ...notice, to: "person+other@example.invalid" })).toBe(false);
    await expect(submitCentralMail("account", { ...input, to: "other@example.invalid" })).rejects.toThrow();
    vi.stubEnv("OUTPOST_CENTRAL_STREAMS", "account,account-canary");
    expect(() => usesCentralMail("account", notice)).toThrow();
    vi.stubEnv("OUTPOST_CENTRAL_STREAMS", "account");
    expect(() => usesCentralMail("account", notice)).toThrow();
    expect(request).not.toHaveBeenCalled();
  });

  it("accepts durable admission and a duplicate with the same opaque occurrence", async () => {
    request.mockResolvedValueOnce(Response.json({ ...headers, state: "queued" }, { status: 202 }))
      .mockResolvedValueOnce(Response.json({ ...headers, deduplicated: true }));
    await submitCentralMail("account", input, "private-event");
    vi.stubEnv("OUTPOST_SERVER_KEY", "sa_" + "c".repeat(32));
    await submitCentralMail("account", input, "private-event");
    const keys = request.mock.calls.map(([url, init]) => {
      expect(url).toBe("https://outpost-server.vercel.app/api/v1/messages");
      expect(new Headers(init?.headers).get("X-Outpost-Stream")).toBe("account");
      expect(init?.redirect).toBe("error");
      const body = JSON.parse(String(init?.body));
      expect(body).toEqual({ ...input, kind: "raw", expiresAt: expect.any(String) });
      return new Headers(init?.headers).get("Idempotency-Key");
    });
    expect(keys[0]).toMatch(/^[a-f0-9]{64}$/);
    expect(keys[1]).toBe(keys[0]);
  });

  it("does not retry ambiguous responses or expose tokens", async () => {
    request.mockRejectedValueOnce(Error("secret")).mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(new Response(null, { status: 403 }));
    for (let i = 0; i < 3; i++) {
      await expect(submitCentralMail("account", input)).rejects.toThrow(/^Central mail submission unavailable$/);
    }
    expect(request).toHaveBeenCalledTimes(3);
  });

  it("refuses unknown streams or missing credentials", async () => {
    vi.stubEnv("OUTPOST_EVENT_KEY", "");
    await expect(submitCentralMail("account", input)).rejects.toThrow();
    vi.stubEnv("OUTPOST_CENTRAL_STREAMS", "unknown");
    expect(() => usesCentralMail("account")).toThrow();
    expect(request).not.toHaveBeenCalled();
  });
});
