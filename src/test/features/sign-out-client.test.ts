/** @vitest-environment happy-dom */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { signOutAccount, signedOutDestination } from "@/lib/auth/sign-out-client";

const mocks = vi.hoisted(() => ({
  defaultSignOutAccount: vi.fn(),
}));

vi.mock("@tgoliveira/secure-auth/react/client", () => ({
  defaultSignOutAccount: mocks.defaultSignOutAccount,
}));

describe("signOutAccount", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.defaultSignOutAccount.mockResolvedValue(undefined);
  });

  it("delegates sign-out to the secure-auth package helper", async () => {
    await signOutAccount();
    expect(mocks.defaultSignOutAccount).toHaveBeenCalledTimes(1);
  });
});

describe("signed-out destination", () => {
  const origin = "https://selahkeep.example.com";
  it.each(["/login", "/login?step=password", "/login/2fa", "//elsewhere.example", "javascript:alert(1)"])(
    "rejects automatic sign-in or an unsafe destination %s",
    (path) => expect(signedOutDestination(path, origin)).toBe("/")
  );
  it("preserves a same-origin signed-out page", () => {
    expect(signedOutDestination("/about", origin)).toBe(origin + "/about");
  });
});
