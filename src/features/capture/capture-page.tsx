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
    action: "receive" | "save" | "retry" | "pair" | "list" | "revoke",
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
    try {
      if (action === "receive") {
        const body = await handoff(owner, { action });
        check();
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
        if (action === "pair") {
          const { code } = await captureApi.pair(keyId);
          check();
          await handoff(owner, { action, code });
          check();
          setMessage("This browser is paired.");
        } else if (action === "revoke" && keyId) {
          await captureApi.revoke(keyId);
          check();
          await handoff(owner, { action: "forget", keyId }).catch(
            () => undefined,
          );
          check();
          setMessage("Access revoked.");
        }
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
        title="Save a response"
        description="Receive a response from this Mac. The assistant cannot browse notes through this connection."
      />
      <Card className="space-y-4">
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
          <Button disabled={busy} onClick={() => run("receive")}>
            Receive response
          </Button>
        )}
        <p role="status" aria-live="polite">
          {busy ? "Working…" : message}
        </p>
        <Link href="/notes" prefetch={false} className="text-[var(--primary)]">
          View notes
        </Link>
      </Card>
      {!draft && (
        <Card className="mt-6 space-y-3">
          <h2 className="text-lg font-semibold tracking-tight">
            Capture connections
          </h2>
          <p className="text-sm text-[var(--muted)]">
            Pair once in Brave. Pairing again replaces the local connection.
            Revoke unused connections below.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => run("pair")}
            >
              Pair this Mac
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => run("list")}
            >
              Show connections
            </Button>
          </div>
          {keys?.length === 0 && <p>No active connections.</p>}
          {keys?.map((k) => (
            <div key={k.keyId} className="flex flex-wrap items-center gap-3">
              <span>
                Mac · {k.keyId.slice(0, 8)} · expires{" "}
                {new Date(k.expiresAt).toLocaleDateString()}
              </span>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => run("pair", k.keyId)}
              >
                Rotate here
              </Button>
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
