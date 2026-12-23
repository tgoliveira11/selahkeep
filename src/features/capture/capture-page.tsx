"use client";

import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { AuthenticatedPage } from "@/components/layout/authenticated-page";
import { useApplicationState } from "@/components/application-state-provider";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/ui/loading-state";
import {
  captureApi,
  type CaptureCommit,
  type CaptureKey,
} from "@/lib/api-client/capture";
import { vaultApi } from "@/lib/api-client/vault";
import { prepareCapture } from "@/lib/crypto-client/capture";
import { generateDefaultNoteTitle } from "@/lib/crypto-client/vault";
import {
  getVaultSessionSnapshot,
  subscribeVaultSession,
} from "@/lib/crypto-client/vault-session";
import { AsyncOwnershipController } from "@/lib/application-state/async-ownership";
import {
  assertVaultAsyncOwnershipCurrent,
  captureVaultAsyncOwnership,
} from "@/lib/application-state/vault-async-ownership";
import { captureDigest } from "@/lib/validation/capture";
import { handoff } from "./bridge";

function leaseId() {
  const state = getVaultSessionSnapshot();
  return state.status === "unlocked" ? state.ownerId + "/" + state.epoch : null;
}

export function CapturePage() {
  const { ownerId, session } = useApplicationState();
  const active = useSyncExternalStore(
    subscribeVaultSession,
    leaseId,
    () => null,
  );
  if (!ownerId || !active?.startsWith(ownerId + "/"))
    return <LoadingState label="Waiting for vault unlock" />;
  return (
    <Review key={active} owner={ownerId} account={session?.user?.email ?? ""} />
  );
}

const field =
  "mt-1 w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3";
function Review({ owner, account }: { owner: string; account: string }) {
  const [draft, setDraft] = useState<{ title: string; body: string } | null>(
    null,
  );
  const [keys, setKeys] = useState<CaptureKey[] | null>(null);
  const [enrollment, setEnrollment] = useState("");
  const [revoked, setRevoked] = useState<CaptureKey | null>(null);
  const [cleanup, setCleanup] = useState("");
  const [paired, setPaired] = useState(false);
  const [received, setReceived] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<CaptureCommit | null>(null);
  const lock = useRef(false);
  const control = useRef(new AsyncOwnershipController());
  useLayoutEffect(() => {
    const current = control.current;
    return () => current.invalidate();
  }, []);

  async function run(
    action:
      | "cleanup"
      | "enroll"
      | "receive"
      | "save"
      | "retry"
      | "pair"
      | "list"
      | "revoke",
    keyId?: string,
  ) {
    if (lock.current) return;
    const id = pending?.bundle.note.id ?? crypto.randomUUID();
    const controller = control.current;
    let guard: ReturnType<typeof captureVaultAsyncOwnership>;
    try {
      guard = captureVaultAsyncOwnership(controller, {
        ownerId: owner,
        resourceId: "capture:" + id,
      });
    } catch {
      return;
    }
    const check = () => assertVaultAsyncOwnershipCurrent(controller, guard);
    lock.current = true;
    setBusy(true);
    setMessage("");
    let sent = false;
    let refreshingDevices = false;
    try {
      if (action === "cleanup" && revoked) {
        setCleanup("Checking this Mac…");
        await handoff(owner, {
          action: "forget",
          keyId: revoked.keyId,
          ...(revoked.inbox ? { mode: "inbox" as const } : {}),
        });
        check();
        setCleanup(
          "Local check complete. Only a matching connection is removed.",
        );
        setRevoked(null);
        return;
      }
      if (action === "receive") {
        const body = await handoff(owner, { action });
        check();
        setReceived(true);
        setDraft({ title: generateDefaultNoteTitle(), body });
      } else if (action === "save" || action === "retry") {
        let operation = pending;
        if (!operation) {
          if (!draft || action !== "save") throw new Error();
          const { encryptedVaultIndex } = await vaultApi.getIndex();
          check();
          const { bundle, digest } = await prepareCapture(
            owner,
            id,
            draft.title,
            draft.body,
            encryptedVaultIndex,
            guard.lease.vaultKey,
            check,
          );
          check();
          const ticket = await handoff(owner, {
            action: "authorize",
            digest,
            id,
          });
          check();
          operation = { ticket, bundle };
          setPending(operation);
        }
        sent = true;
        const result = await captureApi.commit(operation);
        check();
        if (result.saved !== true) throw new Error();
        setPending(null);
        setDraft(null);
        setMessage("Note saved. Only you can review your edits here.");
      } else {
        if (action === "enroll") {
          setEnrollment("Enabling automatic delivery…");
          const { makeRecipient } =
            await import("@/lib/crypto-client/capture-inbox");
          check();
          const { spki, ...fields } = await makeRecipient(
            owner,
            guard.lease.vaultKey,
            check,
          );
          const digest = await captureDigest(fields);
          check();
          const { code } = await captureApi.enroll(digest);
          check();
          await handoff(owner, { action: "pair", code, spki, ...fields });
          check();
          setEnrollment(
            "Automatic inbox enabled on this Mac for " +
              account +
              ". New captures import automatically while your vault is open or at the next unlock. Use Check inbox if a notification is missed.",
          );
          window.dispatchEvent(new Event("selahkeep:inbox-enabled"));
        } else if (action === "pair") {
          const { code } = await captureApi.pair(keyId);
          check();
          await handoff(owner, { action, code });
          check();
          setPaired(true);
          setMessage("This browser is paired.");
        } else if (action === "revoke" && keyId) {
          await captureApi.revoke(keyId);
          check();
          setRevoked(keys?.find((k) => k.keyId === keyId) ?? null);
          setCleanup(
            "Access revoked on the server. The local credential remains on its Mac. Removing it here is optional and may require Keychain permission.",
          );
          setEnrollment("");
          setPaired(false);
          setMessage("Access revoked.");
        }
        refreshingDevices = true;
        setKeys(null);
        const result = await captureApi.list();
        check();
        setKeys(result.keys);
      }
    } catch {
      if (!controller.isCurrent(guard.token)) return;
      try {
        check();
      } catch {
        return;
      }
      if (refreshingDevices) {
        setMessage((previous) =>
          [
            previous,
            "Could not load devices. Choose Show connections to retry.",
          ]
            .filter(Boolean)
            .join(" "),
        );
        return;
      }
      if (action === "enroll")
        setEnrollment(
          "Activation unconfirmed. Check the Brave extension and Mac companion before trying again.",
        );
      if (action === "cleanup")
        setCleanup(
          "Access remains revoked. Local removal could not be confirmed.",
        );
      if (action === "receive") setReceived(false);
      if (action === "pair") setPaired(false);
      setMessage(
        sent
          ? "Save unconfirmed. Retry the same request or check Notes before starting over."
          : action === "receive"
            ? "No response received. Check pairing and send a response within two minutes."
            : "Could not complete this action. Check the connection and pairing.",
      );
    } finally {
      lock.current = false;
      if (
        controller.isCurrent(guard.token) &&
        leaseId() === owner + "/" + guard.lease.epoch
      )
        setBusy(false);
    }
  }
  return (
    <AuthenticatedPage width="settings">
      <PageHeader
        title="AI Capture"
        description="Review a Codex response and save it as an encrypted note. This connection cannot read your existing notes."
      />
      <p role="status" aria-live="polite" className="mb-3 text-sm empty:hidden">
        {busy ? "Working…" : message}
      </p>
      {!draft && (
        <Card className="mb-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold tracking-tight">Connection</h2>
            <Link
              href="/capture/setup"
              prefetch={false}
              className="text-sm font-medium text-[var(--primary)]"
            >
              Setup guide
            </Link>
          </div>
          <p className="text-sm text-[var(--muted)]">
            Install the Brave extension and Mac companion first. Pair once per
            account. If you already paired this Mac, go straight to Incoming
            response.
          </p>
          <details className="rounded-lg border border-[var(--border)] p-3">
            <summary className="cursor-pointer font-medium">
              Automatic encrypted inbox
            </summary>
            <p className="my-3 break-words text-sm">
              Set {account} as the destination for this Mac. This replaces the
              previous automatic destination. Anyone using this Mac account with
              the MCP can submit new responses without review, even when the
              vault is locked. They cannot read notes. The server stores
              encrypted captures until your next vault unlock. Revoke unused
              keys under Connected devices.
            </p>
            <Button disabled={busy} onClick={() => run("enroll")}>
              Enable automatic inbox
            </Button>
            <p role="status" className="mt-3 text-sm font-medium empty:hidden">
              {enrollment}
            </p>
          </details>
          <dl className="space-y-1 text-sm">
            <div className="flex flex-wrap justify-between gap-2">
              <dt>Brave extension</dt>
              <dd>
                {paired || received ? "Responded this session" : "Not checked"}
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <dt>Codex MCP</dt>
              <dd>
                {received ? "Response received" : "No response received yet"}
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <dt>Pairing</dt>
              <dd>
                {paired ? "Paired this session" : "Not verified this session"}
              </dd>
            </div>
          </dl>
          {!paired && (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => run("pair")}
            >
              Pair this Mac
            </Button>
          )}
        </Card>
      )}
      <Card className="space-y-4">
        <h2 className="text-lg font-semibold tracking-tight">
          Incoming response
        </h2>
        <p className="break-words text-sm text-[var(--muted)]">
          Saving to {account}
        </p>
        {draft ? (
          <>
            <label className="block">
              Title
              <input
                className={field}
                autoComplete="off"
                spellCheck={false}
                maxLength={200}
                disabled={busy || !!pending}
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            </label>
            <label className="block">
              Response
              <textarea
                className={field}
                spellCheck={false}
                autoComplete="off"
                rows={12}
                disabled={busy || !!pending}
                value={draft.body}
                onChange={(e) => setDraft({ ...draft, body: e.target.value })}
              />
            </label>
            <div className="flex flex-wrap gap-3">
              <Button
                disabled={busy || !draft.title.trim() || !draft.body.trim()}
                onClick={() => run(pending ? "retry" : "save")}
              >
                {pending ? "Retry same save" : "Save new note"}
              </Button>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setDraft(null);
                  setPending(null);
                  setMessage("");
                }}
              >
                {pending ? "Close review" : "Discard"}
              </Button>
            </div>
          </>
        ) : (
          <>
            <p>
              Ask Codex to save its last response using selahkeep_capture.
              Within two minutes, receive it here, review the text and choose
              Save new note.
            </p>
            <Button disabled={busy} onClick={() => run("receive")}>
              Receive response
            </Button>
          </>
        )}

        <Link
          href="/notes"
          prefetch={false}
          className="block w-fit text-sm font-medium text-[var(--primary)]"
        >
          View notes
        </Link>
      </Card>
      {!draft && (
        <Card className="mt-6 space-y-3">
          <h2 className="text-lg font-semibold tracking-tight">
            Connected devices
          </h2>
          <p className="text-sm text-[var(--muted)]">
            Show connections to review expiry dates or revoke an old Mac. For an
            automatic inbox, enable a new destination before revoking its old
            key. Rotate here sets up manual review.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => run("list")}
            >
              Show connections
            </Button>
          </div>
          <p role="status" className="text-sm empty:hidden">
            {cleanup}
          </p>
          {revoked && (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => run("cleanup")}
            >
              Remove revoked credential from this Mac
            </Button>
          )}
          {keys?.length === 0 && <p>No active connections.</p>}
          {keys?.map((k) => (
            <div key={k.keyId} className="flex flex-wrap items-center gap-3">
              <span>
                {k.inbox ? "Automatic inbox" : "Manual review"} · Mac ·{" "}
                {k.keyId.slice(0, 8)} · expires{" "}
                {new Date(k.expiresAt).toLocaleDateString()}
              </span>
              {!k.inbox && (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => run("pair", k.keyId)}
                >
                  Rotate here
                </Button>
              )}
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => run("revoke", k.keyId)}
              >
                Revoke
              </Button>
            </div>
          ))}
        </Card>
      )}
    </AuthenticatedPage>
  );
}
