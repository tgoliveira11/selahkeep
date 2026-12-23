"use client";
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { watchInbox } from "./bridge";
import { usePathname } from "next/navigation";
import { useApplicationState } from "@/components/application-state-provider";
import { captureApi } from "@/lib/api-client/capture";
import { vaultApi } from "@/lib/api-client/vault";
import { AsyncOwnershipController } from "@/lib/application-state/async-ownership";
import {
  assertVaultAsyncOwnershipCurrent,
  captureVaultAsyncOwnership,
} from "@/lib/application-state/vault-async-ownership";
import {
  getVaultSessionSnapshot,
  subscribeVaultSession,
} from "@/lib/crypto-client/vault-session";

function snapshot() {
  const current = getVaultSessionSnapshot();
  return current.status === "unlocked"
    ? current.ownerId + "/" + current.epoch
    : null;
}
export function InboxImport() {
  const { ownerId, features } = useApplicationState();
  const active = useSyncExternalStore(
    subscribeVaultSession,
    snapshot,
    () => null,
  );
  if (!features?.capture || !ownerId || !active?.startsWith(ownerId + "/"))
    return null;
  return (
    <Drain key={active} owner={ownerId} eligible={!!features.captureInbox} />
  );
}

function Drain({ owner, eligible }: { owner: string; eligible: boolean }) {
  const onCapture = usePathname() === "/capture";
  const [enabled, enable] = useState(false);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  useLayoutEffect(() => {
    function enrolled() {
      enable(true);
    }
    window.addEventListener("selahkeep:inbox-enabled", enrolled);
    return () =>
      window.removeEventListener("selahkeep:inbox-enabled", enrolled);
  }, []);
  const automatic = eligible || enabled;
  const manual = useRef<() => void>(() => {});
  const [status, report] = useState("");
  useLayoutEffect(() => {
    const controller = new AsyncOwnershipController();
    const session = snapshot();
    let live = true;
    let running = false;
    let queued = false;
    let explicit = false;
    const channel =
      automatic && typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel("selahkeep:inbox:" + owner)
        : null;
    function refresh() {
      if (live && session && snapshot() === session)
        window.dispatchEvent(new Event("selahkeep:inbox-imported"));
    }
    if (channel)
      channel.onmessage = (event) => {
        if (event.data === "refresh") refresh();
      };
    async function pull(again: boolean) {
      setBusy(true);
      let count = 0;
      try {
        while (live && count < 10) {
          const guard = captureVaultAsyncOwnership(controller, {
            ownerId: owner,
            resourceId: "inbox-check",
          });
          const { item } = await captureApi.pending();
          assertVaultAsyncOwnershipCurrent(controller, guard);
          if (!item) {
            report(
              count
                ? "AI Capture saved " +
                    count +
                    " new note" +
                    (count === 1 ? "." : "s.")
                : again
                  ? "No pending captures for this account."
                  : "",
            );
            return;
          }
          const entry = captureVaultAsyncOwnership(controller, {
            ownerId: owner,
            resourceId: "inbox:" + item.id,
            encryptedKeyFingerprint: item.wrapped,
          });
          const check = () =>
            assertVaultAsyncOwnershipCurrent(controller, entry);
          const { prepareDeposit } =
            await import("@/lib/crypto-client/capture-inbox");
          check();
          const { encryptedVaultIndex } = await vaultApi.getIndex();
          check();
          const { bundle } = await prepareDeposit(
            owner,
            item,
            encryptedVaultIndex,
            entry.lease.vaultKey,
            check,
          );
          check();
          const result = await captureApi.import(bundle);
          check();
          if (result.saved !== true) throw Error();
          count++;
          refresh();
          channel?.postMessage("refresh");
        }
        if (live) report("Imported ten captures. Check for more.");
      } catch {
        if (live && session && snapshot() === session)
          report(
            "AI Capture sync interrupted. Check your notes before resending.",
          );
      } finally {
        if (live && session && snapshot() === session) setBusy(false);
      }
    }
    const valid = () => live && !!session && snapshot() === session;
    async function drain() {
      if (running || !valid()) return;
      running = true;
      try {
        while (queued && valid()) {
          const userRequested = explicit;
          queued = explicit = false;
          await pull(userRequested);
        }
      } finally {
        running = false;
      }
    }
    function request(userRequested = false) {
      if (!valid()) return;
      queued = true;
      explicit ||= userRequested;
      if (running) return;
      const run = async () => {
        if (queued && valid()) await drain();
      };
      if (navigator.locks) {
        void navigator.locks
          .request("selahkeep:capture-import:" + owner, run)
          .catch(() => {
            if (valid())
              report(
                "AI Capture sync interrupted. Choose Check inbox to retry.",
              );
          });
      } else void run();
    }
    manual.current = () => request(true);
    let stop: (() => void) | undefined;
    const cancel = new AbortController();
    let release: (() => void) | undefined;
    function listen() {
      if (!valid()) return;
      // One unlock read even without a companion. A fresh successful
      // subscription must also recover writes missed during the gap.
      let initial = true;
      const fallback = () => {
        if (!initial || !valid()) return;
        initial = false;
        request();
      };
      const timeout = window.setTimeout(fallback, 1000);
      const disconnect = watchInbox(
        () => request(),
        () => {
          if (!valid()) return;
          initial = false;
          window.clearTimeout(timeout);
          setOffline(false);
          request();
        },
        () => {
          if (!valid()) return;
          setOffline(true);
          fallback();
        },
        valid,
      );
      stop = () => {
        window.clearTimeout(timeout);
        disconnect();
      };
    }
    queueMicrotask(() => {
      if (!automatic || !valid()) return;
      if (!navigator.locks) {
        listen();
        return;
      }
      // One listening tab per unlocked account. A successor checks on takeover.
      void navigator.locks
        .request(
          "selahkeep:capture-listen:" + owner,
          { signal: cancel.signal },
          async () => {
            if (!valid()) return;
            listen();
            await new Promise<void>((resolve) => {
              release = resolve;
            });
          },
        )
        .catch(() => {
          if (valid()) listen();
        });
    });
    return () => {
      live = false;
      controller.invalidate();
      stop?.();
      cancel.abort();
      release?.();
      channel?.close();
      manual.current = () => {};
    };
  }, [owner, automatic]);
  return status || onCapture ? (
    <div role="status" className="mx-4 my-2 text-sm">
      {onCapture && offline && (
        <p>
          Live delivery disconnected. Check the Brave extension and Mac
          companion. You can still check the inbox here.
        </p>
      )}
      {busy
        ? "Checking encrypted inbox…"
        : status || "Missing a response? Check for encrypted captures."}{" "}
      <button
        type="button"
        disabled={busy}
        className="text-[var(--primary)] underline"
        onClick={() => {
          report("");
          manual.current();
        }}
      >
        Check inbox
      </button>{" "}
      {status && (
        <button type="button" onClick={() => report("")}>
          Dismiss
        </button>
      )}
    </div>
  ) : null;
}
