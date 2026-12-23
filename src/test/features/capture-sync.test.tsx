import { it, vi, expect, afterEach, beforeEach } from "vitest";
import {
  act,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { InboxImport } from "@/features/capture/inbox-import";
import { captureApi } from "@/lib/api-client/capture";
import { generateAesKey } from "@/lib/crypto-client/aes-gcm";
import {
  beginVaultOwnerOperation,
  lockVaultSession,
  unlockVaultSession,
} from "@/lib/crypto-client/vault-session";
const owner = crypto.randomUUID();
vi.mock("next/navigation", () => ({ usePathname: () => "/capture" }));
vi.mock("@/components/application-state-provider", () => ({
  useApplicationState: () => ({
    ownerId: owner,
    features: { capture: true, captureInbox: false },
  }),
}));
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
});
it("allows a deliberate check without reloading stale bootstrap and reports empty", async () => {
  const pending = vi
    .spyOn(captureApi, "pending")
    .mockResolvedValue({ item: null });
  render(<InboxImport />);
  await act(async () => {});
  expect(pending).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Check inbox"));
  expect(await screen.findByText(/No pending captures/)).toBeVisible();
  expect(pending).toHaveBeenCalledTimes(1);
});
it("starts sync on activation and ignores a late result after lock", async () => {
  let fail!: () => void;
  const pending = vi.spyOn(captureApi, "pending").mockImplementation(
    () =>
      new Promise((_, reject) => {
        fail = () => reject(new Error());
      }),
  );
  render(<InboxImport />);
  act(() => {
    window.dispatchEvent(new Event("selahkeep:inbox-enabled"));
  });
  await waitFor(() => expect(pending).toHaveBeenCalledTimes(1));
  act(() => lockVaultSession());
  await act(async () => fail());
  expect(screen.queryByRole("status")).toBeNull();
});
