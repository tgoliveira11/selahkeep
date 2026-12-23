import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { LoginTwoFactorPage, SecureAuthUIProvider } from "@tgoliveira/secure-auth/react";
import { testSecureAuthUiConfig } from "@/test/helpers/secure-auth-ui-config";

vi.mock("next-auth/react", () => ({
  useSession: vi.fn(() => ({
    data: {
      user: { id: "user-1", email: "user@example.com" },
      twoFactorPending: true,
      twoFactorVerified: false,
    },
    status: "authenticated",
    update: vi.fn(),
  })),
  signIn: vi.fn(),
  getSession: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: vi.fn(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() })),
  useSearchParams: vi.fn(() => new URLSearchParams("mode=credentials")),
  usePathname: vi.fn(() => "/login/2fa"),
}));

function renderTwoFactorPage() {
  return render(
    <SecureAuthUIProvider config={testSecureAuthUiConfig}>
      <LoginTwoFactorPage initialUsernameEmail="user@example.com" />
    </SecureAuthUIProvider>
  );
}

describe("login 2FA page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the credentials 2FA form when mode=credentials", async () => {
    renderTwoFactorPage();
    expect(
      await screen.findByRole("heading", { name: /two-factor verification/i })
    ).toBeTruthy();
    expect(screen.getByLabelText("Authenticator code")).toBeTruthy();
    expect(screen.getByRole("button", { name: /continue/i })).toBeTruthy();
  });

  it("posts the TOTP form to the 2FA page route", async () => {
    renderTwoFactorPage();
    await screen.findByRole("heading", { name: /two-factor verification/i });
    const form = screen.getByLabelText("Authenticator code").closest("form");
    expect(form?.getAttribute("action")).toBe("/login/2fa");
    expect(form?.getAttribute("method")).toBe("post");
  });

  it("renders oauth form with password-manager username association", async () => {
    const { useSearchParams } = await import("next/navigation");
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams("mode=oauth") as ReturnType<typeof useSearchParams>
    );

    renderTwoFactorPage();
    await screen.findByRole("heading", { name: /two-factor verification/i });
    expect(screen.getByRole("button", { name: /continue/i })).toBeTruthy();
  });

  it.each(["credentials", "oauth"])("submits one complete %s code without a click", async (mode) => {
    const { useSearchParams } = await import("next/navigation");
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams({ mode }) as ReturnType<typeof useSearchParams>
    );
    renderTwoFactorPage();
    const input = await screen.findByLabelText("Authenticator code");
    const submit = vi.spyOn(input.closest("form")!, "requestSubmit").mockImplementation(() => {});
    vi.useFakeTimers();
    try {
      fireEvent.input(input, { target: { value: "12345" } });
      vi.advanceTimersByTime(300);
      expect(submit).not.toHaveBeenCalled();
      fireEvent.input(input, { target: { value: "012345" } });
      vi.advanceTimersByTime(300);
      expect(submit).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
      submit.mockRestore();
    }
  });
});
