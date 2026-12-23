"use client";
import { useLayoutEffect, useState, useSyncExternalStore } from "react";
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
  const [again, retry] = useState(0);
  const [status, report] = useState("");
  useLayoutEffect(() => {
    if (!automatic && !again) return;
    const controller = new AsyncOwnershipController();
    const session = snapshot();
    let live = true;
    async function pull() {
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
          window.dispatchEvent(new Event("selahkeep:inbox-imported"));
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
    queueMicrotask(() => {
      if (live) void pull();
    });
    return () => {
      live = false;
      controller.invalidate();
    };
  }, [owner, again, automatic]);
  return status || onCapture ? (
    <div role="status" className="mx-4 my-2 text-sm">
      {busy
        ? "Checking encrypted inbox…"
        : status || "Expecting a response sent while the vault was open?"}{" "}
      <button
        type="button"
        disabled={busy}
        className="text-[var(--primary)] underline"
        onClick={() => {
          report("");
          retry((n) => n + 1);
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
