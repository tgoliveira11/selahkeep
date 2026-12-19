import "server-only";

import { createHash, createHmac } from "node:crypto";

const streams = ["account"] as const;
type Stream = typeof streams[number];
type Mail = { to: string; subject: string; html: string; text?: string };
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const unavailable = (): never => { throw new Error("Central mail submission unavailable"); };

export function usesCentralMail(stream: Stream): boolean {
  if (process.env.OUTPOST_CENTRAL_STREAMS?.trim() !== stream ||
      process.env.OUTPOST_ACCOUNT_CANARY !== undefined) return unavailable();
  return true;
}

// Secure Auth 0.15.0 hashes its 32-byte base64url tokens with the configured pepper.
// Repeated copies in the button and plain text must represent one occurrence.
function tokenDigest(mail: Mail): string | undefined {
  const tokens = new Set<string>();
  for (const body of [mail.text ?? "", mail.html]) {
    for (const match of body.matchAll(/(?:[?&]|&amp;)token=([^&#\s"'<>]*)/g)) {
      if (!/^[A-Za-z0-9_-]{43}$/.test(match[1])) return unavailable();
      tokens.add(match[1]);
    }
  }
  if (!tokens.size) return undefined;
  const pepper = process.env.NEXTAUTH_SECRET?.trim();
  if (!pepper || tokens.size !== 1) return unavailable();
  return createHash("sha256").update(pepper + ":" + [...tokens][0]).digest("hex");
}

// Resolve the route before entering this function. A timeout may mean a committed
// admission. Never retry on a different route or expose the provider response.
export async function submitCentralMail(stream: Stream, mail: Mail, event?: string): Promise<void> {
  const key = process.env.OUTPOST_SERVER_KEY;
  const secret = process.env.OUTPOST_EVENT_KEY;
  if (!key || !/^sa_[A-Za-z0-9_-]{32}$/.test(key) || !secret || secret.length < 32 ||
      secret === key || !usesCentralMail(stream)) return unavailable();
  const { to, subject, text, html } = mail;
  const occurrence = createHmac("sha256", secret)
    .update(JSON.stringify(["selahkeep/mail/v1", stream, to, event || [subject, text, html]]))
    .digest("hex");
  try {
    const response = await fetch("https://outpost-server.vercel.app/api/v1/messages", {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000),
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", "X-Outpost-Stream": stream, "Idempotency-Key": occurrence },
      body: JSON.stringify({ kind: "raw", to, subject, html, tokenDigest: tokenDigest(mail), ...(text ? { text } : {}),
        expiresAt: new Date(Date.now() + 300_000).toISOString() }),
    });
    if (response.status !== 202 && response.status !== 200) return unavailable();
    const receipt = await response.json();
    if (typeof receipt?.messageId !== "string" || !uuid.test(receipt.messageId) ||
        typeof receipt.correlationId !== "string" || !uuid.test(receipt.correlationId) ||
        (response.status === 202 ? receipt.state !== "queued" : receipt.deduplicated !== true)) unavailable();
  } catch {
    unavailable();
  }
}
