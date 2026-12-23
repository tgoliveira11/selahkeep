

## Experimental local capture

When explicitly enabled, Account links to AI Capture at /capture. The unlocked settings view uses the existing card and button styles, shows the destination account and requires explicit confirmation. Disabled by default. See [capture setup and release gates](../../docs/CAPTURE_MCP.md).

Account separates AI Capture from note and board integrations. The Capture card links to `/capture` and the shared guide at `/capture/setup`. Connection status reflects actions in the current session. Incoming response and Connected devices use explicit requests. Disabled tools have no card. Direct links to disabled sharing return to Account.

Below 480px the signed-in header keeps the brand mark and accessible product name while reserving space for the vault timer and menu. The link to notes has its own line in AI Capture.

## Automatic Capture and public home

The signed-out Stillness home pairs an illustrated journal with a local sample notebook, feature links and privacy FAQ. The demo uses fictional data. AI Capture offers manual review and an optional Automatic encrypted inbox for one account per Mac. Enroll while unlocked. The server accepts encrypted submissions while locked and the browser imports on unlock. Connected devices distinguishes manual and automatic credentials.

### Delivery and revocation feedback

Enrollment confirms the destination beside the button and triggers an inbox check in the current unlocked session. Capture 0.2.0 automatically requests import on local delivery while unlocked. For missed notices, open AI Capture and select Check inbox. Empty, failed and saved results are distinct. No periodic requests run. Revoking server access leaves the local credential in place. Optional cleanup immediately after revocation may request Keychain permission. A stale revoked automatic credential will block delivery until removed or replaced.

### Interrupted delivery

An unlocked listener retries a dropped local port up to four times with backoff. Returning to the tab can restart disconnected listeners. No recurring inbox requests run. The normal unlock check still works without the extension. Each restored subscription checks once for missed deliveries. AI Capture shows a disconnection notice and keeps Check inbox available. Locking or replacing the owner cancels reconnection.

## SelahKeep Capture MCP

The public hero links to #mcp when Capture and API keys are enabled. A token-styled example shows manual and automatic delivery, the write-only boundary and setup and privacy links. This static section makes no API calls and leaves signed-in navigation unchanged.
