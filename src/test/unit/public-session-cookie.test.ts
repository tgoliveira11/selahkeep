import { afterEach, describe, expect, it, vi } from "vitest";
import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";

describe("account cookie boundary", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it.each(["expired", "tampered", "revoked", "pending", "absent"])(
    "denies admin navigation for %s credentials",
    async (state) => {
      const secret = "test-only-cookie-boundary";
      vi.stubEnv("NEXTAUTH_SECRET", secret);
      vi.stubEnv("NEXTAUTH_URL", "https://example.test");
      vi.stubEnv("AUTH_ADMIN_ENABLED", "true");
      const { proxy } = await import("@/proxy");
      const token = await encode({
        secret,
        maxAge: state === "expired" ? -3600 : 600,
        token: {
          sub: "fixture",
          sessionInvalidated: state === "revoked",
          twoFactorPending: state === "pending",
          twoFactorVerified: state !== "pending",
        },
      });
      const req = new NextRequest("https://example.test/admin");
      if (state !== "absent") {
        req.cookies.set("__Secure-next-auth.session-token", state === "tampered" ? token + "x" : token);
      }
      const response = await proxy(req);
      expect(new URL(response.headers.get("location")!).pathname).toBe(
        state === "pending" ? "/login/2fa" : "/login"
      );
    }
  );
});
