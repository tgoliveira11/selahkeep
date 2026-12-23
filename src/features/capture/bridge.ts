const storeExtension = "jlmfhmbefoolahhkcmfmogdmiifmmafg";
const unpackedExtension = "mbadnlcmggaoiblppfepfnainkapgmbm";
type Message =
  | { action: "receive" }
  | {
      action: "pair";
      code: string;
      recipient?: string;
      spki?: string;
      iv?: string;
      wrapped?: string;
    }
  | { action: "forget"; mode?: "inbox"; keyId: string }
  | { action: "authorize"; digest: string; id: string };

export async function handoff(
  owner: string,
  message: Message,
): Promise<string> {
  const runtime = (
    window as Window & {
      chrome?: {
        runtime?: {
          sendMessage(
            id: string,
            data: Message & { owner: string },
          ): Promise<Record<string, unknown>>;
        };
      };
    }
  ).chrome?.runtime;
  if (
    !runtime ||
    window !== window.top ||
    window.location.pathname !== "/capture"
  )
    throw new Error("Bridge unavailable");
  const payload = { ...message, owner };
  const result = await runtime
    .sendMessage(storeExtension, payload)
    .catch((error: unknown) => {
      // During migration only. Never replay after delivery or a native host failure.
      if (
        !(error instanceof Error) ||
        error.message !==
          "Could not establish connection. Receiving end does not exist."
      )
        throw error;
      return runtime.sendMessage(unpackedExtension, payload);
    });
  switch (message.action) {
    case "receive":
      if (
        typeof result?.responseText === "string" &&
        result.responseText.trim() &&
        [...result.responseText].length <= 32000 &&
        new TextEncoder().encode(result.responseText).length <= 65536
      )
        return result.responseText;
      break;
    case "authorize":
      if (
        typeof result?.ticket === "string" &&
        /^[A-Za-z0-9_-]{43}$/.test(result.ticket)
      )
        return result.ticket;
      break;
    case "pair":
      if (
        message.recipient
          ? result?.inbox === "enabled"
          : result?.paired === "yes"
      )
        return "";
      break;
    case "forget":
      if (result.done === "yes") return "";
      break;
  }
  throw new Error("Handoff unavailable");
}

type InboxPort = {
  disconnect(): void;
  onMessage: { addListener(callback: (event: unknown) => void): void };
  onDisconnect: { addListener(callback: () => void): void };
};

// Only subscribe while the active vault has an enrolled inbox. No account
// information, credentials or payload ever pass through this receive-only port.
export function watchInbox(
  onSignal: () => void,
  onReady: () => void,
  onOffline: () => void,
  isCurrent: () => boolean,
) {
  type Runtime = {
    connect(id: string, options: { name: string }): InboxPort;
    lastError?: unknown;
  };
  const delays = [250, 1000, 3000, 10000];
  let current: InboxPort | undefined;
  let stopped = false;
  let failures = 0;
  let timer: number | undefined;
  function cancelTimer() {
    window.clearTimeout(timer);
    timer = undefined;
  }
  // Retry only local port registration. Failed attempts never request an import.
  function retry() {
    if (stopped || !isCurrent()) return;
    cancelTimer();
    onOffline();
    const delay = delays[failures++];
    if (delay !== undefined) timer = window.setTimeout(() => attach(), delay);
  }
  function attach(index = 0) {
    if (stopped || current || !isCurrent()) return;
    cancelTimer();
    const runtime = (window as Window & { chrome?: { runtime?: Runtime } })
      .chrome?.runtime;
    const id = [storeExtension, unpackedExtension][index];
    if (!id || window !== window.top || !runtime?.connect) {
      retry();
      return;
    }
    let port: InboxPort;
    try {
      port = runtime.connect(id, { name: "inbox-v1" });
    } catch {
      attach(index + 1);
      return;
    }
    current = port;
    let readyAt: number | undefined;
    function dropped() {
      if (stopped || current !== port) return;
      current = undefined;
      cancelTimer();
      if (readyAt === undefined) {
        attach(index + 1);
        return;
      }
      // Bound rapid crash/reconnect cycles even if each host briefly says ready.
      if (performance.now() - readyAt > 30000) failures = 0;
      retry();
    }
    timer = window.setTimeout(() => {
      if (current !== port || stopped) return;
      dropped();
      port.disconnect();
    }, 2500);
    port.onMessage.addListener((event) => {
      if (stopped || current !== port) return;
      if (event === "ready" && readyAt === undefined) {
        cancelTimer();
        readyAt = performance.now();
        onReady();
      } else if (event === "inbox" && readyAt !== undefined) onSignal();
    });
    port.onDisconnect.addListener(() => {
      void runtime.lastError;
      dropped();
    });
  }
  function resume() {
    if (current || stopped || document.visibilityState === "hidden") return;
    failures = 0;
    attach();
  }
  attach();
  window.addEventListener("focus", resume);
  window.addEventListener("pageshow", resume);
  document.addEventListener("visibilitychange", resume);
  return () => {
    stopped = true;
    cancelTimer();
    window.removeEventListener("focus", resume);
    window.removeEventListener("pageshow", resume);
    document.removeEventListener("visibilitychange", resume);
    current?.disconnect();
  };
}
