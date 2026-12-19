# M30 · Account mail migration

This release sends new account events only through Outpost Server. Remove OUTPOST_ACCOUNT_CANARY, set OUTPOST_CENTRAL_STREAMS=account and keep OUTPOST_ENCRYPTION_MODE=ml-kem-768. There is no local worker or alternate transport. Never submit vault data.

Exercise the verification and password-reset paths, disabled accounts, expired tokens and account recovery during an outage. The production change requires independent recovery evidence. Retain only the access needed for historical review.

## Central delivery contract

Server-only variables belong to one environment and application. Keep production values out of previews. Set OUTPOST_SERVER_KEY to the service's dedicated Secure Auth messages:send key and OUTPOST_EVENT_KEY to a separate random secret with at least 32 bytes of entropy. Keep the latter stable across authentication key rotations. Never copy a legacy suppression secret or any Vault key. Scope senders, recipient policy, template origins, quotas and callback routing on the Server.

Only the account stream is accepted. Missing, stale or unknown settings fail closed. Configure the same streams at the Server before enabling admission. The adapter sends only raw subject, body, recipient and a five-minute expiration over HTTPS to the fixed /api/v1/messages endpoint. X-Outpost-Stream selects an allowed purpose. The authenticated project supplies its default From. Local metadata and clear event identifiers do not travel with the request.

An accepted response requires a queued 202 or deduplicated 200 with message and correlation UUIDs. Neither proves provider delivery. An ambiguous response or denial must never trigger a second transport. Resolve it against the original Server ledger before any retry. The opaque occurrence HMAC binds the application, purpose, recipient and stable event (or content when Secure Auth exposes no event ID). Identical Secure Auth notifications with no distinct event identifier retain legacy content deduplication semantics. Do not enable a stream requiring distinct identical notices until its producer supplies a durable occurrence ID.

## Rollout conditions

1. Confirm per-project isolation, strict ML-KEM-768 sealing and authorized worker recovery before moving real mail. Verify link origins, expiry, superseded links, suppression continuity, retention and callbacks by receipt. Turn off engagement tracking for links carrying credentials.
2. Freeze new work during each boundary change. Record existing provider outcomes and unresolved IDs. Try an approved canary in isolation. Do not mirror production submissions or roll an unresolved request to another route.
3. Stop legacy wakes for switched streams. Preserve historical rows, suppression evidence and callback retention without sending pending work. Keep unrelated streams isolated.
4. To roll back, freeze submissions and reconcile each ID. Revert the selected route only for new occurrences. The Server keeps responsibility for previously admitted work.

## Link validation

The client binds account links to the existing Secure Auth token record using the same SHA-256 digest as Secure Auth 0.15.0. A single 43-character base64url token can appear in both message parts. Missing NEXTAUTH_SECRET, conflicting tokens and malformed token parameters stop submission. The secret stays in this application. Use a Server version that accepts tokenDigest and checks the pending verification, reset or magic link against its authoritative source before dispatch. Never record raw tokens in logs.

## Release verification

Run `npm ci`, `npm run validate` and `node scripts/check-central-mail.mjs .` in a clean checkout with CI placeholders. These checks validate the package, build and routes. Verify the live project policy and sender, token cancellation, provider outcomes and recovery separately. Keep the old release disabled after cutover, including its cron and manual worker endpoints. Retain historical migrations and rows without replay.
