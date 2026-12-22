import { beforeEach, expect, it, vi } from "vitest";
import { DELETE, GET, POST } from "@/app/api/vault/admin/config/route";
import { AdminForbiddenError } from "@/lib/auth/require-platform-admin";
import { VaultAdminConfigStorageError } from "@/modules/vault/repositories/vault-admin-config-storage-error";
import { apiError } from "@/lib/api-helpers";

const mocks = vi.hoisted(() => ({
  admin: vi.fn(),
  list: vi.fn(),
  write: vi.fn(),
  remove: vi.fn(),
}));
vi.mock("@/lib/auth/require-platform-admin", async (original) => ({
  ...(await original<typeof import("@/lib/auth/require-platform-admin")>()),
  requirePlatformAdmin: mocks.admin,
}));
vi.mock(
  "@/modules/vault/repositories/vault-admin-config-override-repository",
  () => ({
    listVaultAdminConfigOverrideRecords: mocks.list,
    upsertVaultAdminConfigOverride: mocks.write,
    deleteVaultAdminConfigOverride: mocks.remove,
  }),
);
const override = { key: "emergencyModeEnabled", value: false };
const req = (method: string, body: unknown = override) =>
  new Request("http://localhost/api/vault/admin/config", {
    method,
    body: method === "GET" ? undefined : JSON.stringify(body),
  });
beforeEach(() => {
  vi.resetAllMocks();
  mocks.admin.mockResolvedValue({});
  mocks.list.mockResolvedValue({});
});
for (const [method, handler] of Object.entries({ GET, POST, DELETE })) {
  it(
    method + " checks the admin before accessing any configuration",
    async () => {
      mocks.admin.mockRejectedValueOnce(new AdminForbiddenError());
      expect((await handler(req(method))).status).toBe(403);
      for (const op of [mocks.list, mocks.write, mocks.remove])
        expect(op).not.toHaveBeenCalled();
    },
  );
  it(
    method +
      " distinguishes unavailable configuration storage from unexpected errors",
    async () => {
      mocks.list.mockRejectedValueOnce(
        new VaultAdminConfigStorageError("Unavailable"),
      );
      expect((await handler(req(method))).status).toBe(503);
      mocks.list.mockRejectedValueOnce(new Error("test detail"));
      const response = await handler(req(method));
      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({ error: "Internal server error" });
    },
  );
  it(
    method + " returns resolved configuration after authorized operations",
    async () => {
      const response = await handler(req(method));
      expect(response.status).toBe(200);
      expect((await response.json()).entries.length).toBeGreaterThan(0);
      if (method === "POST")
        expect(mocks.write).toHaveBeenCalledWith(override.key, false);
      if (method === "DELETE")
        expect(mocks.remove).toHaveBeenCalledWith(override.key);
      expect(mocks.list).toHaveBeenCalledOnce();
    },
  );
}
it("rejects incomplete requests and forbidden override keys before mutations", async () => {
  expect((await POST(req("POST", { key: override.key }))).status).toBe(400);
  expect(
    (await POST(req("POST", { key: "unknown", value: true }))).status,
  ).toBe(400);
  expect((await DELETE(req("DELETE", {}))).status).toBe(400);
  expect(mocks.write).not.toHaveBeenCalled();
  expect(mocks.remove).not.toHaveBeenCalled();
});
it.each([
  ["ConflictError", 409],
  ["RateLimitStoreUnavailableError", 503],
  ["ChallengeError", 400],
  ["ValidationError", 400],
  ["ReauthenticationRequiredError", 401],
  ["VersionsUnavailableError", 503],
  ["AttachmentsUnavailableError", 503],
  ["KanbanUnavailableError", 503],
  ["KanbanVersionsUnavailableError", 503],
  ["KanbanDisabledError", 404],
  ["VaultPlaintextRejectionError", 400],
  ["AdminForbiddenError", 403],
  ["IntegrationsDisabledError", 404],
  ["UnauthorizedIntegrationError", 401],
  ["ForbiddenError", 403],
  ["IntegrationPlaintextRejectionError", 400],
] as const)(
  "maps %s to HTTP %i without serializing other fields",
  async (name, status) => {
    const response = apiError(
      { name, message: "public", detail: "internal" },
      "test",
    );
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: "public" });
  },
);
