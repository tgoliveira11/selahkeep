import { afterEach, beforeEach, it, expect, vi } from "vitest";
import { POST } from "@/app/api/integrations/capture/[action]/route";
import { captureService } from "@/modules/integrations/services/capture";
import {
  requireFullyAuthenticatedUser,
  UnauthorizedError,
} from "@/lib/auth/session";
import { enforceRateLimit, RateLimitError } from "@/modules/rate-limit";
import { prepareCapture } from "@/lib/crypto-client/capture";
import { generateAesKey } from "@/lib/crypto-client/aes-gcm";

vi.mock("@/modules/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/rate-limit")>()),
  enforceRateLimit: vi.fn(),
}));
vi.mock("@/modules/integrations/services/capture", () => ({
  captureService: {
    pair: vi.fn(),
    list: vi.fn(),
    revoke: vi.fn(),
    authorize: vi.fn(),
    redeem: vi.fn(),
    commit: vi.fn(),
  },
}));
vi.mock("@/lib/auth/session", () => ({
  requireFullyAuthenticatedUser: vi.fn(),
  UnauthorizedError: class extends Error {},
}));
const origin = "https://example.test";
const id = crypto.randomUUID(),
  secret = "a".repeat(43);
function send(
  action: string,
  data: unknown = {},
  headers: Record<string, string> = { origin },
) {
  const body = JSON.stringify(data);
  return POST(
    new Request(origin + "/api/integrations/capture/" + action, {
      method: "POST",
      body,
      headers: {
        "content-type": "application/json",
        "content-length": String(Buffer.byteLength(body)),
        ...headers,
      },
    }),
    { params: Promise.resolve({ action }) },
  );
}
beforeEach(() => {
  vi.stubEnv("SELAHKEEP_CAPTURE_ENABLED", "true");
  vi.stubEnv("AUTH_API_KEYS_ENABLED", "true");
  vi.stubEnv("APP_BASE_URL", origin);
  vi.mocked(requireFullyAuthenticatedUser).mockResolvedValue({
    id,
    email: "",
    accountSessionId: "test",
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
it("rejects untrusted origins, malformed calls and disabled requests before session or limiter", async () => {
  const limit = vi.mocked(enforceRateLimit);
  expect((await send("pair", { owner: id })).status).toBe(400);
  expect(
    (await send("pair", {}, { origin: "https://other.test" })).status,
  ).toBe(403);
  expect(
    (await send("list", {}, { origin, "content-length": "123456" })).status,
  ).toBe(400);
  expect(
    (await send("authorize", {}, { authorization: "Bearer sa_invalid" }))
      .status,
  ).toBe(401);
  expect((await send("redeem", { code: secret })).status).toBe(403);
  expect((await send("commit", { body: "private" })).status).toBe(400);
  expect((await send("toString")).status).toBe(404);
  vi.stubEnv("SELAHKEEP_CAPTURE_ENABLED", "false");
  expect((await send("pair")).status).toBe(404);
  expect(requireFullyAuthenticatedUser).not.toHaveBeenCalled();
  expect(limit).not.toHaveBeenCalled();
});
it("binds management and commit to the full session", async () => {
  vi.mocked(captureService.list).mockResolvedValue({ keys: [] });
  vi.mocked(captureService.pair).mockResolvedValue({ code: secret });
  vi.mocked(captureService.revoke).mockResolvedValue({ revoked: true });
  vi.mocked(captureService.commit).mockResolvedValue({ saved: true });
  for (const action of ["list", "pair"])
    expect((await send(action)).status).toBe(200);
  expect((await send("revoke", { keyId: id })).status).toBe(200);
  expect(captureService.revoke).toHaveBeenCalledWith(id, id);
  const { bundle } = await prepareCapture(
    id,
    crypto.randomUUID(),
    "Title",
    "Response",
    null,
    await generateAesKey(),
    () => {},
  );
  expect((await send("commit", { ticket: secret, bundle })).status).toBe(200);
  expect(captureService.commit).toHaveBeenCalledWith(id, secret, bundle);
});
it("keeps native credentials separate and redacts failures", async () => {
  vi.mocked(captureService.authorize).mockResolvedValue({ ticket: secret });
  vi.mocked(captureService.redeem).mockResolvedValue({
    keyId: id,
    ownerId: id,
    rawKey: "fixture",
  });
  expect(
    (
      await send(
        "authorize",
        { id, digest: "f".repeat(64) },
        { authorization: "Bearer sp_" + secret },
      )
    ).status,
  ).toBe(200);
  expect((await send("redeem", { code: secret }, {})).status).toBe(200);
  expect(requireFullyAuthenticatedUser).not.toHaveBeenCalled();
  for (const [error, status] of [
    [new UnauthorizedError("private"), 401],
    [new RateLimitError("private"), 429],
    [new Error("private"), 409],
  ] as const) {
    vi.mocked(requireFullyAuthenticatedUser).mockRejectedValueOnce(error);
    const result = await send("list");
    expect(result.status).toBe(status);
    expect(await result.text()).not.toContain("private");
  }
});

it("rejects malformed inbox calls before authentication or database access", async () => {
  const bearer = { authorization: "Bearer sp_" + secret };
  for (const data of [
    { id, recipient: id, body: "plain" },
    { id, recipient: id, sealed: "invalid" },
  ]) {
    expect((await send("deposit", data, bearer)).status).toBe(400);
  }
  expect((await send("pending", {}, bearer)).status).toBe(403);
  expect((await send("import", { body: "plain" })).status).toBe(400);
  expect(enforceRateLimit).not.toHaveBeenCalled();
});
