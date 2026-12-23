# Save an assistant response locally

Experimental, off by default. Use only synthetic data in the demo. The assistant already knows the response it sends. This tool has no operation to inspect a vault, fetch a saved note, obtain edits, learn the account or check whether a save succeeded. It cannot protect against other tools independently granted browser or filesystem access, compromised local software, or a malicious client build. Keep the assistant outside your private browser profile.

## Personal Mac installation for the live site

Use a trusted Mac account and a single trusted Brave profile. Requires Brave in Applications, Xcode command line tools, Node 24, npm and Codex CLI. Run `sh packages/selahkeep-capture-mcp/install-mac.sh` once from a verified checkout. This builds a separate local copy in ~/Library/Application Support/SelahKeep/Capture, registers the Brave native host and adds the stdio server to Codex. It refuses to overwrite an existing installation. The local build uses an ad hoc signature like the personal Outpost host. Do not redistribute this binary.

In brave://extensions enable developer mode and load the printed dist/extension directory. Confirm the extension ID is mbadnlcmggaoiblppfepfnainkapgmbm. Open the live site at https://www.selahkeep.com, unlock the intended account and choose Account → AI Capture → Pair this Mac. Start a new Codex session, request a response, then ask “Salve sua última resposta no SelahKeep”. Check the account and literal text before clicking Save new note. The assistant cannot verify completion.

For removal or upgrade, revoke the connection, remove the extension, run `codex mcp remove selahkeep_capture`, and remove only the com.selahkeep.capture.json registration under BraveSoftware/Brave-Browser/NativeMessagingHosts and the SelahKeep/Capture folder under ~/Library/Application Support. Verify any remaining Keychain entry before deleting it. The local demo does not use this installation.

## Test with synthetic data

Install Docker and run npm ci in the project first. SecureAuth 0.16.3 provides the personal API key service.

1. From SelahKeep with no local environment files and port 3001 free, run `sh scripts/capture-demo.sh`. It builds the app, starts disposable loopback PostgreSQL and opens a separate Brave profile with the unpacked extension. No global MCP registration or browser installation is required.
2. Register a throwaway account and set up a vault. Open Account → AI Capture, check the account and click Pair this Mac. The Mac stores the personal API credential in Keychain separately for each account and origin. Restarting the native host preserves pairing. A new demo database creates a different account. Revoke before ending the demo.
3. In another terminal at the project root run `node packages/selahkeep-capture-mcp/example.mjs`. Click Receive response within two minutes. Review the literal draft, edit it and explicitly save. Verify in Notes. Repeat with discard, lock and revoke. The example client stays open for two minutes.
4. For a real assistant request use a fresh Codex CLI session from this directory with the command below. Ask “Salve sua última resposta no SelahKeep”. Check the preview because a model can paraphrase. A client may retain its own transcript and tool arguments. Do not send private vault content to it.

```sh
codex -c 'mcp_servers.selahkeep_capture.command="node"' -c "mcp_servers.selahkeep_capture.args=[\"$PWD/packages/selahkeep-capture-mcp/server.mjs\"]"
```

5. Revoke the connection, close the test browser, stop the launcher with Ctrl+C and delete the printed temporary profile. The database is discarded.

## Boundaries and rollout

- Phase 0 and 3. The SDK discovers only selahkeep_save_response over stdio. It accepts responseText up to 32,000 Unicode code points and 64 KiB. A single local Unix socket holds one offer for up to 120 seconds. The companion checks UID and peer executable path. Protect the installation directory. Only submitted or not_completed returns. An offer has no destination identity until a paired browser takes it. Use a single trusted Mac user and check the receiving account before sending.
- Phases 1 and 2. SecureAuth owns the personal key lifecycle with audience selahkeep-capture and scope selahkeep:capture:submit. The browser manages pairing, rotation and revocation. The native host exchanges a short-lived code directly. A failed local key write may require revoking an orphaned key. No admin credential fallback. Both AUTH_API_KEYS_ENABLED and SELAHKEEP_CAPTURE_ENABLED must be true and APP_BASE_URL must match the page origin.
- Phase 4. An explicit receive transfers text through Native Messaging into a lease-bound review. No Markdown execution, clipboard, remote draft storage or polling. Lock and owner changes discard local state. A request already sent can still commit.
- Phase 5. On confirmation the crypto client reads the encrypted index and uses existing vault and note keys to prepare a new note, version and replacement index. Only their digest and random ID go through native authorization. A 60-second receipt binds the owner, key and bundle. Session commit checks ownership, active key, AAD, digest and previous index under lock. Creation, version, index, receipt and audit share a transaction. Retry the identical request on ambiguous failure. If the index changed or a receipt expired, check Notes before resubmitting. Migration 0026 stores operation verifiers and identifiers. Cleanup runs in bounded batches on issuance.
- Phase 6. Run npm run validate in SelahKeep and npm test inside the MCP directory after building. For the app integration test set CAPTURE_DATABASE_TEST=1 only against migrated disposable localhost capture_test with the pinned package. Test local and production compilation separately. The SDK and Brave exercise does not certify a specific live chat client.
- Phase 7. With both flags enabled in a synthetic production build run node scripts/check-public-db.mjs. The local run counted zero socket attempts and dispatches for startup, public home, robots, missing pages, tested static assets and malformed capture requests. The browser exercise saw zero additional status requests during receipt. Pairing, key management, valid-looking credentials, index retrieval, authorization and save can use PostgreSQL. Existing security polling remains. After authorized rollout compare equivalent 24-hour Neon operations and request counts, errors, p95 and CU-hours without SQL probes. Never record payloads, credentials or identifiers in measurement logs.

## Mac credential storage

The native host uses the same generic-password Keychain APIs as Outpost. The API key never enters the MCP process, TOML, browser storage or command arguments. There is no memory or file fallback. Only the API credential and its account and key identifiers are stored, never note or vault keys. Revocation invalidates the server key first. If local removal fails, use Keychain Access to delete the matching com.selahkeep.capture. item on the paired Mac. Revoke any orphaned server entry after failed pairing.

Receive checks only the exact account and origin attributes with user interaction disallowed. A missing item or failed lookup stops before consuming an offer. Never retry a failed preview by reading secret data. The local marker cannot establish that a server key is active. Preview does not contact the server. Only the authorization step and matching a key for local removal need to read credential data. Pairing and rotation write to Keychain. macOS may request permission for those operations, particularly after replacing an ad hoc signed binary. No credential migration or changes to the Keychain access list are required.

After building, run `sh test-keychain.sh` in the MCP directory on macOS. Separate processes exercise creation, preview without secret reads, invalid actions, denied authorization, account separation, rotation and deletion using a unique synthetic item. The test binary is separate from the browser host.

## Deployment and rollback

Enable only after migrating the target database and verifying APP_BASE_URL matches the production origin. The local Brave test used a synthetic account, terminated the native connection after pairing and delivered a long Unicode fixture through a new host process. A separate Keychain test exercised rotation and deletion. Neither test proves the live site or authenticates a real account. Public binary distribution and other browser profiles need a separate signing, identity and isolation review.

To roll back, revoke keys while management is available, disable capture, remove the local extension and MCP registration, and restore the previous app and package. Leave the additive table in place pending retention review. Saved notes are ordinary vault notes.

## Store distribution

Build the store ZIP with the command in the root README. The package targets Brave on macOS with the separately installed native companion. Its single purpose is to relay a response from the local MCP client to the owner's review screen. Native messaging connects to the companion. Only the production site can initiate external messages. The privacy disclosure is at https://www.selahkeep.com/capture-privacy.

The ZIP excludes the unpacked key. The site, native host and registration pin store ID jlmfhmbefoolahhkcmfmogdmiifmmafg. During migration the unpacked ID is used only when Chromium reports no receiving end for the store ID. Remove this fallback and the second native origin after migration. Never wildcard the origin. Test pairing, review, encrypted save and revocation with the signed store installation before removing the unpacked version. Keep the local build available for rollback. Publishing the website does not distribute the extension or install the Mac host.

Admin → Set up AI Capture opens `/admin/capture`. It explains store installation, the separate Mac companion, Codex registration, pairing and revocation. The guide never contacts the extension or requests notes. Open AI Capture leads to the separate personal review flow.

Account separates AI Capture from note and board integrations. The Capture card links to `/capture` and the shared guide at `/capture/setup`. Connection status reflects actions in the current session. Incoming response and Connected devices use explicit requests. Disabled tools have no card. Direct links to disabled sharing return to Account.

## Automatic Capture and public home

The preceding review instructions apply to manual mode. For automatic delivery, install the current companion with its locked dependencies and production host. Replacing an ad hoc signed host may require reauthorization. Restart Brave and Codex. With the vault unlocked, choose AI Capture → Automatic encrypted inbox → Enable automatic inbox. Reload the app. Enroll only on a trusted Mac. All clients granted the tool can now submit new responses without review to this one destination, even with the browser closed. Enabling another destination replaces the local selection. Revoke obsolete keys under Connected devices.

The MCP returns stored only after the server acknowledges encrypted storage. It cannot verify later import. The Mac may shut down after this receipt. Without enrollment, submitted indicates a two-minute manual handoff. For not_completed check the connection and pending notes before retrying. Repeating a submission may create a second note. Background access fails closed on Keychain denial.

Open the vault to import up to ten entries per batch. An open vault with Capture 0.2.0 imports on local delivery. Check inbox continues after a full batch. There is no background polling. Failed entries stay encrypted and can delay subsequent imports. Revocation blocks future deliveries and preserves queued items. For rollback disable Capture, revert the application and companion together, retain the tables and protected keys for recovery.

### Delivery and revocation feedback

Enrollment confirms the destination beside the button and triggers an inbox check in the current unlocked session. Capture 0.2.0 automatically requests import on local delivery while unlocked. For missed notices, open AI Capture and select Check inbox. Empty, failed and saved results are distinct. No periodic requests run. Revoking server access leaves the local credential in place. Optional cleanup immediately after revocation may request Keychain permission. A stale revoked automatic credential will block delivery until removed or replaced.

## Live Capture delivery on Mac

Update the stdio server and signal.mjs together. Install the signed capture-events executable, private dist/inbox.signal marker (0600) and com.selahkeep.capture.events.json next to the original host registration. Both registrations must point to their installed executables. Keep the existing signed Keychain host where possible. Restart Codex and refresh the vault tab. For removal unregister both hosts.

A confirmed deposit causes one constant-byte write. The browser waits for local readiness with a single one-second startup fallback. It coalesces notifications during import. No recurring checks run. Other devices and closed or suspended tabs can miss the local event. Unlock or Check inbox recovers those items. Rollback by restoring the previous MCP server and unregistering the event host. The stored ciphertext and manual recovery remain available.

### Interrupted delivery

An unlocked listener retries a dropped local port up to four times with backoff. Returning to the tab can restart disconnected listeners. No recurring inbox requests run. The normal unlock check still works without the extension. Each restored subscription checks once for missed deliveries. AI Capture shows a disconnection notice and keeps Check inbox available. Locking or replacing the owner cancels reconnection.

## SelahKeep Capture MCP

See the [client packaging guide](../docs/distribution/README.md). The npm client requires the Mac companion and Brave extension.
