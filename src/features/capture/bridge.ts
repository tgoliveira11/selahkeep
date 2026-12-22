const extension = "mbadnlcmggaoiblppfepfnainkapgmbm";
type Message =
  | { action: "receive" }
  | { action: "pair"; code: string }
  | { action: "forget"; keyId: string }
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
  const result = await runtime.sendMessage(extension, { ...message, owner });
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
      if (result?.paired === "yes") return "";
      break;
    case "forget":
      return "";
  }
  throw new Error("Handoff unavailable");
}
