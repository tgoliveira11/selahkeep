import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveAppBootstrap, resolveAuthUIConfig } from "@/lib/app-bootstrap";

const mocks = vi.hoisted(() => ({
  headers: new Headers(),
  session: vi.fn(),
  resolved: vi.fn(),
  guest: vi.fn(),
  account: vi.fn(),
  vault: vi.fn(),
}));
vi.mock("@/lib/passkey/vault-device-binding-cookie", () => ({
  readVaultDeviceBindingIdFromCookies: () => null,
}));
vi.mock("next/headers", () => ({ headers: () => mocks.headers }));
vi.mock("@/lib/auth/session", () => ({ getAppSession: mocks.session }));
vi.mock("@/lib/secure-auth", () => ({
  secureAuth: {
    getServices: () => ({ userPreferencesService: { isEnabled: () => false } }),
    getResolvedUIConfig: mocks.resolved,
    getPublicUIConfig: mocks.guest,
  },
}));
vi.mock("@/server/repositories/user-repository", () => ({ userRepository: { findById: mocks.account } }));
vi.mock("@/server/services/vault-service", () => ({ vaultService: { getStatus: mocks.vault } }));

describe("server bootstrap", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.headers = new Headers();
    mocks.guest.mockReturnValue({});
    mocks.resolved.mockResolvedValue({ login: { twoStep: true } });
    mocks.session.mockResolvedValue(null);
  });

  it("skips both reads for guests and resolves overrides for auth forms", async () => {
    expect(await resolveAppBootstrap()).toMatchObject({
      session: null, ownerId: null, adminAccess: false, vaultStatus: null,
    });
    expect(mocks.session).not.toHaveBeenCalled();
    expect(mocks.resolved).not.toHaveBeenCalled();
    expect(await resolveAuthUIConfig()).toEqual({ login: { twoStep: true } });
  });

  it.each(["cookie", "authorization"])("delegates %s to the session authority", async (name) => {
    mocks.headers.set(name, "invalid");
    expect(await resolveAppBootstrap()).toMatchObject({ ownerId: null, adminAccess: false });
    expect(mocks.session).toHaveBeenCalledOnce();
    expect(mocks.resolved).toHaveBeenCalledOnce();
    expect(mocks.guest).not.toHaveBeenCalled();
  });

  it("isolates account, guest, pending and replacement snapshots", async () => {
    mocks.headers.set("cookie", "fixture");
    mocks.session.mockResolvedValueOnce({ user: { id: "a" } });
    mocks.account.mockResolvedValueOnce({ role: "admin" });
    mocks.vault.mockResolvedValueOnce({ configured: true });
    expect(await resolveAppBootstrap()).toMatchObject({ ownerId: "a", adminAccess: true });

    mocks.headers.delete("cookie");
    expect(await resolveAppBootstrap()).toMatchObject({
      ownerId: null, adminAccess: false, vaultStatus: null,
    });
    mocks.headers.set("cookie", "fixture");
    mocks.session.mockResolvedValueOnce({ user: { id: "b" }, twoFactorPending: true });
    expect(await resolveAppBootstrap()).toMatchObject({ ownerId: null, vaultStatus: null });
    expect(mocks.vault).toHaveBeenCalledOnce();

    mocks.session.mockResolvedValueOnce({ user: { id: "b" } });
    mocks.account.mockResolvedValueOnce({ role: "user", email: "b@example.test" });
    mocks.vault.mockRejectedValueOnce(new Error("offline"));
    expect(await resolveAppBootstrap()).toMatchObject({
      ownerId: "b", adminAccess: false, vaultStatus: "unavailable",
    });
    expect(mocks.vault).toHaveBeenLastCalledWith("b", null);

    mocks.session.mockResolvedValueOnce({ user: { id: "b" } });
    mocks.account.mockRejectedValueOnce(new Error("offline"));
    await expect(resolveAppBootstrap()).rejects.toThrow("Account bootstrap");
  });
});
