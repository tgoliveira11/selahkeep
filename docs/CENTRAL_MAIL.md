# M30 · Account mail migration

The release candidate routes the account stream through Outpost Server when OUTPOST_CENTRAL_STREAMS=account. Preserve OUTPOST_ENCRYPTION_MODE=ml-kem-768. Disable prior wakes when switching the account stream. The account provider retains the application's templates and only submits the intended message. Never supply vault contents, keys or other metadata.

Exercise the verification and password-reset paths, disabled accounts, expired tokens and account recovery during an outage. The production change requires independent recovery evidence. Retain only the access needed for historical review.

## Central delivery contract

Server-only variables belong to one environment and application. Keep production values out of previews. Set OUTPOST_SERVER_KEY to the service's dedicated Secure Auth messages:send key and OUTPOST_EVENT_KEY to a separate random secret with at least 32 bytes of entropy. Keep the latter stable across authentication key rotations. Never copy a legacy suppression secret or any Vault key. Scope senders, recipient policy, template origins, quotas and callback routing on the Server.

OUTPOST_CENTRAL_STREAMS is a comma-separated list. Empty selects the original route. Unknown entries fail closed. Configure the same streams at the Server before enabling admission. The adapter sends only raw subject, body, recipient and a five-minute expiration over HTTPS to the fixed /api/v1/messages endpoint. X-Outpost-Stream selects an allowed purpose. The authenticated project supplies its default From. Local metadata and clear event identifiers do not travel with the request.

An accepted response requires a queued 202 or deduplicated 200 with message and correlation UUIDs. Neither proves provider delivery. An ambiguous response or denial must never trigger a second transport. Resolve it against the original Server ledger before any retry. The opaque occurrence HMAC binds the application, purpose, recipient and stable event (or content when Secure Auth exposes no event ID). Identical Secure Auth notifications with no distinct event identifier retain legacy content deduplication semantics. Do not enable a stream requiring distinct identical notices until its producer supplies a durable occurrence ID.

## Rollout conditions

1. Confirm per-project isolation, strict ML-KEM-768 sealing and authorized worker recovery before moving real mail. Verify link origins, expiry, superseded links, suppression continuity, retention and callbacks by receipt. Turn off engagement tracking for links carrying credentials.
2. Freeze new work during each boundary change. Record existing provider outcomes and unresolved IDs. Try an approved canary in isolation. Do not mirror production submissions or roll an unresolved request to another route.
3. Stop legacy wakes for switched streams. Preserve historical rows, suppression evidence and callback retention without sending pending work. Keep unrelated streams isolated.
4. To roll back, freeze submissions and reconcile each ID. Revert the selected route only for new occurrences. The Server keeps responsibility for previously admitted work.

## Offline retirement artifact

From a reviewed checkout, use Node 24 and a populated npm cache. Use CI placeholders during the build. Never copy development or production environment files. The generator copies tracked application assets into a fresh temporary directory. It leaves the checkout, deployments and stored messages untouched.

```sh
stage=$(node scripts/stage-central-mail.mjs)
(cd "$stage" && npm ci --offline --ignore-scripts --no-audit --no-fund && npm run typecheck && npm run build)
node scripts/check-central-mail.mjs "$stage"
```

The build and route checks are offline evidence only. They do not establish live acceptance, provider delivery, drain or permission to delete data.

The generated profile removes the embedded dependency, admin widgets, cron and queue routes. The sender requires strict encryption and central admission. The regular release installation must still provision the application's Swagger and FFmpeg assets using its reviewed package scripts.

## Account canary

For a restricted first release set OUTPOST_CENTRAL_STREAMS=account-canary and OUTPOST_ACCOUNT_CANARY to the single lowercase owner address in production. The application selects a transport before submission. Only recognized link-free Secure Auth notifications for the owner qualify. Verification, password reset and magic sign-in links, unknown templates, encoded markup and other accounts continue through the embedded route. Keep its worker enabled during this stage. A central error never falls back to local dispatch. Keep the Server eligibility restriction independent. Verify the exact address and the active policy before promotion. Remove OUTPOST_ACCOUNT_CANARY and switch to account together only after ordinary enrollment and observation pass. Do not use the retirement profile for this stage.
