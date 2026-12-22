"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { vaultApi, type VaultStatus } from "@/lib/api-client/vault";
import {
  deriveClientStatusFromServer,
  type VaultClientStatus,
  type VaultSetupPhase,
} from "@/lib/vault/vault-status";
import { useVaultSessionUnlocked } from "@/features/vault/use-vault-session-unlocked";
import { subscribeVaultSession } from "@/lib/crypto-client/vault-session";
import { useApplicationState } from "@/components/application-state-provider";

// Sibling consumers mounting in one React commit share only that dispatch.
// Do not cache a response or reuse a request across snapshots or later ticks.
const dispatches = new WeakMap<object, Promise<VaultStatus>>();
export function dispatchVaultStatus(snapshot: object) {
  const previous = dispatches.get(snapshot);
  if (previous) return previous;
  const request = vaultApi.status();
  dispatches.set(snapshot, request);
  queueMicrotask(() => dispatches.delete(snapshot));
  return request;
}

type VaultClientStatusState =
  | { status: "loading" }
  | {
      status: "ready";
      serverStatus: VaultStatus;
      setupPhase: VaultSetupPhase;
      clientStatus: VaultClientStatus;
    }
  | { status: "error"; message: string };

export function useVaultClientStatus(): VaultClientStatusState & {
  recheck: () => void;
} {
  const application = useApplicationState();
  const ownerId = application.ownerId;
  const vaultUnlocked = useVaultSessionUnlocked();
  const [serverStatus, setServerStatus] = useState<VaultStatus | null>(() =>
    application.vaultStatus !== "unavailable" ? application.vaultStatus : null,
  );
  const [fetchError, setFetchError] = useState<string | null>(() =>
    application.vaultStatus === "unavailable"
      ? "Failed to load vault status"
      : null,
  );
  const [hasLoaded, setHasLoaded] = useState(
    application.vaultStatus !== null &&
      application.vaultStatus !== "unavailable" &&
      // Immediately after setup the persistent bootstrap can still say "not configured".
      // Wait for this mount's refresh before deciding to redirect back to setup.
      !(vaultUnlocked && !application.vaultStatus.setupComplete),
  );
  const [recheckToken, setRecheckToken] = useState(0);
  const requestGenerationRef = useRef(0);

  const recheck = useCallback(() => {
    setRecheckToken((token) => token + 1);
  }, []);

  useEffect(() => {
    // subscribeVaultSession emits the initial snapshot synchronously. The
    // effect below already loads it. Subsequent lock/unlock events recheck.
    let subscribing = true;
    const unsubscribe = subscribeVaultSession(() => {
      if (!subscribing) recheck();
    });
    subscribing = false;
    return unsubscribe;
  }, [recheck]);

  useEffect(() => {
    if (!ownerId) {
      return;
    }

    const generation = ++requestGenerationRef.current;
    const requestOwnerId = ownerId;

    dispatchVaultStatus(application)
      .then((status) => {
        if (
          generation === requestGenerationRef.current &&
          requestOwnerId === ownerId
        ) {
          setServerStatus(status);
          setFetchError(null);
          setHasLoaded(true);
        }
      })
      .catch((error: unknown) => {
        if (
          generation === requestGenerationRef.current &&
          requestOwnerId === ownerId
        ) {
          setServerStatus(null);
          setFetchError(
            error instanceof Error
              ? error.message
              : "Failed to load vault status",
          );
          setHasLoaded(true);
        }
      });

    return () => {
      requestGenerationRef.current += 1;
    };
  }, [application, ownerId, recheckToken]);

  if (!ownerId || !hasLoaded) {
    return { status: "loading", recheck };
  }

  if (fetchError || !serverStatus) {
    return {
      status: "error",
      message: fetchError ?? "Failed to load vault status",
      recheck,
    };
  }

  const clientStatus = deriveClientStatusFromServer(
    serverStatus,
    vaultUnlocked,
  );

  return {
    status: "ready",
    serverStatus,
    setupPhase: serverStatus.setupPhase,
    clientStatus,
    recheck,
  };
}
