import { renderToString } from "react-dom/server";
import { SessionProvider } from "next-auth/react";
import { SecureAuthUIProvider } from "@tgoliveira/secure-auth/react";
import { describe, expect, it, vi } from "vitest";
import Login from "@/app/(auth)/login/page";
import Challenge from "@/app/(auth)/login/2fa/page";
import { testSecureAuthUiConfig } from "@/test/helpers/secure-auth-ui-config";

const query = vi.hoisted(() => new URLSearchParams());
vi.mock("next/navigation", () => ({
  useSearchParams: () => query,
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => query.has("mode") ? "/login/2fa" : "/login",
}));
vi.mock("@/lib/secure-auth", () => ({ secureAuth: { getServices: vi.fn() } }));
vi.mock("@tgoliveira/secure-auth/next", () => ({
  getLoginTwoFactorInitialUsernameEmail: async () => "credentials@example.invalid",
}));

function initialMarkup(page: React.ReactNode, oauth = false) {
  const session = oauth ? {
    user: { id: "test", email: "test@example.invalid" },
    expires: "2099-01-01T00:00:00Z",
    twoFactorPending: true,
    twoFactorVerified: false,
  } : null;
  return renderToString(
    <SessionProvider session={session}>
      <SecureAuthUIProvider config={testSecureAuthUiConfig}>{page}</SecureAuthUIProvider>
    </SessionProvider>
  );
}

describe("SecureAuth initial HTML before hydration", () => {
  it("starts guests on email with a passkey option even for ambiguous steps", async () => {
    query.delete("mode");
    const html = initialMarkup(await Login({ searchParams: Promise.resolve({ step: ["password", "password"] }) }));
    expect(html).toMatch(/autocomplete="username"/i);
    expect(html).toMatch(/passkey/i);
    expect(html).not.toMatch(/autocomplete="one-time-code"/i);
  });

  it("offers current-password autofill on a direct password request", async () => {
    query.delete("mode");
    const html = initialMarkup(await Login({ searchParams: Promise.resolve({ step: "password" }) }));
    expect(html).toMatch(/autocomplete="current-password"/i);
    expect(html).toMatch(/checking passkey support/i);
  });

  it.each(["credentials", "oauth"])("renders the %s challenge immediately", async (mode) => {
    // Password and passkey both arrive at the credentials challenge.
    query.set("mode", mode);
    const html = initialMarkup(await Challenge({ searchParams: Promise.resolve({ mode }) }), mode === "oauth");
    expect(html.match(/autocomplete="one-time-code"/gi)).toHaveLength(1);
    expect(html).toContain(mode === "oauth" ? "test@example.invalid" : "credentials@example.invalid");
    expect(html).not.toMatch(/autocomplete="current-password"/i);
  });
});
