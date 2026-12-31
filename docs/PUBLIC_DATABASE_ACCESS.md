# Public requests and Neon wake-ups

The static sitemap shares the robots proxy shortcut. The production check covers GET and HEAD for both files. Optional measurement uses no database, persistent visitor identifier or third-party script in the application document. Browser storage holds only a yes/no choice. Each accepted view uses a new random ID, so unique visitor and session counts are not meaningful.

## Reproduction

Start from dce3b30 and the candidate in separate clean workspaces. Use Node 24, npm ci, the synthetic CI environment from .github/workflows/ci.yml, no local env files, and a dummy DATABASE_URL on loopback port 45983. Build each with npm run build and run the candidate's scripts/check-public-db.mjs from each build directory. Use --baseline only for the original build. For phase attribution in the baseline copy, add console.log markers immediately around the two awaits in src/lib/app-bootstrap.ts. Use only phase-session, phase-session-end, phase-config and phase-config-end as literal labels. The harness consumes these markers in memory.

For the browser pass, set TEST_BROWSER to a Chromium executable and NODE_PATH to a temporary node_modules containing playwright-core (tested with 1.57.0 and Brave). The browser uses a temporary context, blocks nonlocal destinations, waits for network idle, checks React event bindings and follows the login link. The default HTTP-only run skips that part. No browser dependency is added to the app.

The check runs Next's production handler on loopback, simulates both hosts, and intercepts postgres.js dispatch in the bundled code and socket connect separately. It fails the socket locally before any SQL can reach a server. Dispatch counts represent attempted queries, never completed SQL. The hook depends on the pinned bundle shape. The recovery form is a positive control that must exercise both counters. The first request starts a cold process at /, then the check records the first observation per method separately from warm p95. A failed database prevents successful override-cache fills, so these numbers do not estimate live query volume. The test covers local Next behavior, not Vercel edge caches or DNS.

## Findings

No connection during module startup. The original first driver dispatch and socket attempt occurred inside getResolvedUIConfig, after the anonymous getAppSession returned. Secure Auth 0.15.0 calls configOverrideService.getOverrides on a cache miss. No additional database traffic appeared through anonymous hydration. Both methods showed the same per-request counts.

| Route | Original dispatch / connect | Candidate dispatch / connect |
| --- | --- | --- |
| / | 1 / 1 | 0 / 0 |
| /robots.txt | 1 / 1 (404) | 0 / 0 (200) |
| hidden-file probe | 1 / 1 | 0 / 0 (404) |
| static worklet | 0 / 0 | 0 / 0 |
| /forgot-password | 1 / 1 | 1 / 1 |

Final paired local run, warm p95 in ms. Each method had 100 observations after the first, with 1,000 for the static worklet. The cold home GET took 160.45 ms originally and 147.47 ms in the candidate.

| Route | GET original → candidate | HEAD original → candidate |
| --- | --- | --- |
| / | 6.16 → 4.83 | 3.71 → 2.28 |
| /robots.txt | 3.75 → 0.56 | 2.97 → 0.70 |
| hidden-file probe | 4.00 → 2.13 | 2.96 → 1.34 |
| static worklet | 0.50 → 0.49 | 0.34 → 0.33 |
| /forgot-password | 3.37 → 3.43 | 2.83 → 2.76 |

Early static GET samples ranged from 0.65 → 1.00 ms to 0.65 → 0.63 ms in reverse order. Increasing to 1,000 requests gave 0.44 → 0.50 ms in one run and the figures above in the final run. No consistent regression emerged. Static responses had zero database activity throughout. Check again under production load.

Home hydration plus automatic prefetch added zero attempts. Following the login link issued one dispatch and one connection attempt in the candidate. The original shared layout reused the previously fetched configuration. Cookie rejection tests use signed synthetic fixtures, including the package invalidation marker. Revocation against a live database and actual mail delivery were outside the offline run.

The root uses the package's public server configuration only when both credential headers are absent. Even an unrelated cookie conservatively retains full bootstrap. A cookie never authorizes access. The auth layout obtains resolved configuration on entry, including client-side navigation. Only request-scoped React deduplication is added. Polling, session authority, account lookup, vault leases, private data and personalized HTML caching are unchanged.

Recovery submission remains package-owned with the original rate limits and anti-enumeration behavior. Avoiding the form GET read would require an authoritative package snapshot of public overrides with invalidation on admin changes and a defined failure policy. Do not substitute environment defaults for the form. No global legacy-domain redirect was applied. Validate registered OAuth callbacks, passkey RP ID and origins, cookie scope, recovery URLs and historical deep links separately before changing hosts.

## Rollback and observation

- Revert the public file and robots-only proxy exception together for indexing or routing failures. Keep real 404s.
- Revert the bootstrap and auth layout together for auth settings, session, isolation or vault regressions. Restore default link prefetch separately only if needed.
- Revert the proxy and CSP helper signature together for nonce regressions. The lazy admin imports can be reverted independently for admin failures.
- Verify cookie rejection, account replacement, recovery, nonce uniqueness and vault lock/unlock after a rollback. Stop rollout immediately for failures of authentication, isolation, CSP or vault access.

After an authorized deployment, compare 24 hours against equivalent weekday/time windows using Neon operations and Vercel Request Logs only. No SQL probes. Separate controlled visits from real traffic. Aggregate normalized routes, starts, CU-hours, suspended time, errors and p95. Mark simultaneous or ambiguous starts separately. Compare idle starts per equal traffic volume, targeting 85% fewer. Investigate p95 increases over 10%. A later request can wake the same compute, so route counts do not predict proportional savings.

## Consent smoke test

Start a synthetic production build on loopback port 3271 with VERCEL_ENV=production and GA4_MEASUREMENT_ID=G-1234567890. With the temporary browser dependencies above, run `node scripts/check-landing-measurement.mjs`. It maps the canonical host to loopback and supplies iframe fetch metadata because Playwright reissues the request. It replaces the Google tag with a counter and aborts every other external request. The check covers opt-in, refusal, withdrawal, navigation and the queued configuration. It cannot verify ingestion by Google.

Disable automatic page views globally and per configuration. Send one explicit canonical homepage event. Check with the actual tag in a temporary browser with all outbound collection intercepted. Expect zero events before consent, one canonical view on acceptance and none after withdrawal. The sandbox has an inert cookie interface because opaque documents throw on cookie reads. Never grant same-origin access.
