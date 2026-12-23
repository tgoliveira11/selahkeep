import { beforeEach, afterEach, it, expect, vi } from "vitest";
import {
  screen,
  render,
  fireEvent,
  act,
  waitFor,
} from "@testing-library/react";
import { CapturePage } from "@/features/capture/capture-page";
import { handoff } from "@/features/capture/bridge";
import { vaultApi } from "@/lib/api-client/vault";
import { captureApi } from "@/lib/api-client/capture";
import { generateAesKey } from "@/lib/crypto-client/aes-gcm";
import {
  beginVaultOwnerOperation,
  lockVaultSession,
  unlockVaultSession,
} from "@/lib/crypto-client/vault-session";
import { dispatchVaultStatus } from "@/features/vault/use-vault-client-status";

const owner = crypto.randomUUID();
vi.mock("@/components/application-state-provider", () => ({
  useApplicationState: () => ({
    ownerId: owner,
    features: { capture: true, captureInbox: false },
  }),
}));
vi.mock("@/features/capture/bridge", () => ({ handoff: vi.fn() }));

beforeEach(async () => {
  await unlockVaultSession(
    await generateAesKey(),
    "password",
    beginVaultOwnerOperation(owner),
  );
});
afterEach(() => {
  act(() => lockVaultSession());
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it("shares sibling status dispatches only in one tick for one snapshot", async () => {
  const status = vi
    .spyOn(vaultApi, "status")
    .mockResolvedValue({ initialized: false } as never);
  const snapshot = {};
  expect(dispatchVaultStatus(snapshot)).toBe(dispatchVaultStatus(snapshot));
  await dispatchVaultStatus({});
  await dispatchVaultStatus(snapshot);
  expect(status).toHaveBeenCalledTimes(3);
});
it("renders literal content and discards without calling the backend", async () => {
  const http = vi.spyOn(globalThis, "fetch");
  vi.mocked(handoff).mockResolvedValueOnce("<img src='https://example.test'>");
  render(<CapturePage />);
  fireEvent.click(screen.getByText("Receive response"));
  expect(await screen.findByLabelText("Response")).toHaveValue(
    "<img src='https://example.test'>",
  );
  expect(document.querySelector("img")).toBeNull();
  fireEvent.click(screen.getByText("Discard"));
  expect(screen.queryByLabelText("Response")).toBeNull();
  expect(http).not.toHaveBeenCalled();
});
it("does not commit a late handoff after locking", async () => {
  let finish!: (text: string) => void;
  vi.mocked(handoff).mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  render(<CapturePage />);
  fireEvent.click(screen.getByText("Receive response"));
  act(() => lockVaultSession());
  await act(async () => {
    finish("late");
  });
  expect(screen.queryByDisplayValue("late")).toBeNull();
});
it("retries the identical encrypted operation after losing a receipt", async () => {
  vi.mocked(handoff)
    .mockResolvedValueOnce("Original")
    .mockResolvedValueOnce("ticket");
  vi.spyOn(vaultApi, "getIndex").mockResolvedValue({
    encryptedVaultIndex: null,
  });
  const save = vi
    .spyOn(captureApi, "commit")
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue({ saved: true });
  render(<CapturePage />);
  fireEvent.click(screen.getByText("Receive response"));
  fireEvent.change(await screen.findByLabelText("Response"), {
    target: { value: "Edited on device" },
  });
  fireEvent.click(screen.getByText("Save new note"));
  await waitFor(() =>
    expect(screen.getByText("Retry same save")).toBeEnabled(),
  );
  fireEvent.click(screen.getByText("Retry same save"));
  await screen.findByText(/Note saved/);
  expect(save.mock.calls[0][0] === save.mock.calls[1][0]).toBe(true);
  expect(
    JSON.stringify([save.mock.calls, vi.mocked(handoff).mock.calls]).includes(
      "Edited on device",
    ),
  ).toBe(false);
});

it("waits for explicit actions and reports observed connection status only", async () => {
  const list = vi.spyOn(captureApi, "list").mockResolvedValue({ keys: [] });
  vi.spyOn(captureApi, "pair").mockResolvedValue({ code: "test" });
  vi.mocked(handoff).mockResolvedValueOnce("");
  render(<CapturePage />);
  for (const name of [
    "AI Capture",
    "Connection",
    "Incoming response",
    "Connected devices",
  ])
    expect(screen.getByRole("heading", { name })).toBeInTheDocument();
  expect(screen.getByText("Not verified this session")).toBeInTheDocument();
  expect(handoff).not.toHaveBeenCalled();
  expect(list).not.toHaveBeenCalled();
  expect(screen.queryByText("No active connections.")).toBeNull();
  fireEvent.click(screen.getByText("Pair this Mac"));
  expect(await screen.findByText("Paired this session")).toBeInTheDocument();
  expect(handoff).toHaveBeenCalledWith(owner, { action: "pair", code: "test" });
  expect(list).toHaveBeenCalledOnce();
});

it("does not show an empty device list when the request fails", async () => {
  vi.spyOn(captureApi, "list").mockRejectedValueOnce(new Error("offline"));
  render(<CapturePage />);
  fireEvent.click(screen.getByText("Show connections"));
  await screen.findByText(/Could not load devices/);
  expect(screen.queryByText("No active connections.")).toBeNull();
});

it("revokes on the server without requesting Keychain access", async () => {
  const keyId = crypto.randomUUID();
  vi.spyOn(captureApi, "list")
    .mockResolvedValueOnce({
      keys: [{ keyId, inbox: true, expiresAt: "2027-03-01" }],
    })
    .mockResolvedValue({ keys: [] });
  const revoke = vi.spyOn(captureApi, "revoke").mockResolvedValue({});
  render(<CapturePage />);
  fireEvent.click(screen.getByText("Show connections"));
  fireEvent.click(await screen.findByText("Revoke"));
  expect(await screen.findByText(/Access revoked on the server/)).toBeVisible();
  expect(revoke).toHaveBeenCalledWith(keyId);
  expect(handoff).not.toHaveBeenCalled();
  vi.mocked(handoff).mockRejectedValueOnce(new Error("denied"));
  fireEvent.click(screen.getByText("Remove revoked credential from this Mac"));
  expect(await screen.findByText(/Access remains revoked/)).toBeVisible();
  expect(handoff).toHaveBeenCalledWith(owner, {
    action: "forget",
    mode: "inbox",
    keyId,
  });
  expect(revoke).toHaveBeenCalledTimes(1);
});
