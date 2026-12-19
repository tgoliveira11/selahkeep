import "server-only";

import { createHmac } from "node:crypto";

const streams = ["account"] as const;
type Stream = typeof streams[number];
type Mail = { to: string; subject: string; html: string; text?: string };
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const unavailable = (): never => { throw new Error("Central mail submission unavailable"); };

// Restrict the first cohort to the published Secure Auth notification templates.
// Any new subject, link, encoded content or unexpected markup stays local.
const noticeSubjects = new Set([
  "New sign-in to SelahKeep",
  "Your SelahKeep password was changed",
  "Two-factor authentication disabled on SelahKeep",
  "Your SelahKeep email address was changed",
  "Magic link sign-in to SelahKeep",
]);

function isAccountNotice(mail: Mail): boolean {
  if (!noticeSubjects.has(mail.subject) || !mail.html || !mail.text) return false;
  const plainHtml = mail.html.replace(/<\/?(?:p|strong)>|<br\/>/g, "");
  const unsafe = /[<>&%/\\=?]|https?:|www\.|token\b/i;
  return !unsafe.test(plainHtml) && !unsafe.test(mail.text);
}

export function usesCentralMail(stream: Stream, mail?: Mail): boolean {
  const config = process.env.OUTPOST_CENTRAL_STREAMS;
  if (!config) return false;
  const enabled = config.split(",").map(s => s.trim());
  if (enabled.some(s => s !== "account-canary" && !streams.some(known => known === s))) unavailable();
  if (stream === "account") {
    const canary = process.env.OUTPOST_ACCOUNT_CANARY;
    if (enabled.includes("account-canary")) {
      if (enabled.includes("account") || !canary || canary !== canary.toLowerCase() ||
          !/^[a-z0-9._+-]+@[a-z0-9.-]+[.][a-z]{2,}$/.test(canary) || !mail) return unavailable();
      return mail.to.toLowerCase() === canary && isAccountNotice(mail);
    }
    if (enabled.includes("account") && canary !== undefined) return unavailable();
  }
  if (!enabled.includes(stream)) return false;
  return true;
}

// Resolve the route before entering this function. A timeout may mean a committed
// admission. Never retry on a different route or expose the provider response.
export async function submitCentralMail(stream: Stream, mail: Mail, event?: string): Promise<void> {
  const key = process.env.OUTPOST_SERVER_KEY;
  const secret = process.env.OUTPOST_EVENT_KEY;
  if (!key || !/^sa_[A-Za-z0-9_-]{32}$/.test(key) || !secret || secret.length < 32 ||
      secret === key || !usesCentralMail(stream, mail)) return unavailable();
  const { to, subject, text, html } = mail;
  const occurrence = createHmac("sha256", secret)
    .update(JSON.stringify(["selahkeep/mail/v1", stream, to, event || [subject, text, html]]))
    .digest("hex");
  try {
    const response = await fetch("https://outpost-server.vercel.app/api/v1/messages", {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000),
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", "X-Outpost-Stream": stream, "Idempotency-Key": occurrence },
      body: JSON.stringify({ kind: "raw", to, subject, html, ...(text ? { text } : {}),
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
