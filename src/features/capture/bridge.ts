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
