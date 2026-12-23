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

it("coalesces live deliveries during a read and disconnects on lock", async () => {
  let signal!: (value: string) => void;
  const disconnect = vi.fn();
  const connect = vi.fn(() => ({
    disconnect,
    onMessage: {
      addListener(fn: typeof signal) {
        signal = fn;
      },
    },
    onDisconnect: { addListener: vi.fn() },
  }));
  vi.stubGlobal("chrome", { runtime: { connect } });
  try {
    let finish!: () => void;
    const pending = vi
      .spyOn(captureApi, "pending")
      .mockResolvedValue({ item: null })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = () => resolve({ item: null });
          }),
      );
    render(<InboxImport />);
    expect(connect).not.toHaveBeenCalled();
    await act(async () => {
      window.dispatchEvent(new Event("selahkeep:inbox-enabled"));
    });
    expect(connect).toHaveBeenCalledTimes(1);
    act(() => {
      signal("ready");
      signal("inbox");
      signal("inbox");
    });
    expect(pending).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    expect(pending).toHaveBeenCalledTimes(2);
    await act(async () => signal("bad"));
    expect(pending).toHaveBeenCalledTimes(2);
    await act(async () => signal("inbox"));
    expect(pending).toHaveBeenCalledTimes(3);
    act(() => lockVaultSession());
    expect(disconnect).toHaveBeenCalledOnce();
    await act(async () => signal("inbox"));
    expect(pending).toHaveBeenCalledTimes(3);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("recovers missed deliveries after a local disconnect without polling the inbox", async () => {
  vi.useFakeTimers();
  const ports: { message?: (s: string) => void; lost?: () => void }[] = [];
  const connect = vi.fn(() => {
    const handlers: (typeof ports)[number] = {};
    ports.push(handlers);
    return {
      disconnect: vi.fn(),
      onMessage: {
        addListener(fn: typeof handlers.message) {
          handlers.message = fn;
        },
      },
      onDisconnect: {
        addListener(fn: typeof handlers.lost) {
          handlers.lost = fn;
        },
      },
    };
  });
  vi.stubGlobal("chrome", { runtime: { connect } });
  try {
    const pending = vi
      .spyOn(captureApi, "pending")
      .mockResolvedValue({ item: null });
    render(<InboxImport />);
    await act(async () => {
      window.dispatchEvent(new Event("selahkeep:inbox-enabled"));
    });
    await act(async () => ports[0].message!("ready"));
    expect(pending).toHaveBeenCalledTimes(1);
    act(() => ports[0].lost!());
    expect(screen.getByText(/Live delivery disconnected/)).toBeVisible();
    act(() => {
      vi.advanceTimersByTime(250);
      ports[1].lost!();
      ports[2].lost!();
      vi.advanceTimersByTime(1000);
    });
    expect(pending).toHaveBeenCalledTimes(1);
    await act(async () => {
      ports[3].message!("ready");
      ports[3].message!("ready");
      ports[0].message!("inbox");
    });
    expect(pending).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/Live delivery disconnected/)).toBeNull();
    act(() => vi.advanceTimersByTime(120000));
    expect(pending).toHaveBeenCalledTimes(2);
    act(() => {
      ports[3].lost!();
      lockVaultSession();
      vi.advanceTimersByTime(60000);
    });
    expect(connect).toHaveBeenCalledTimes(4);
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
