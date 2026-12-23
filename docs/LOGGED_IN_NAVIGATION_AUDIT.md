# Logged-in Navigation Audit

Account and sidebar sign-out use the SecureAuth revocation helper once, then replace the current document with the signed-out destination. Admin sign-out goes to the public home.

Last updated: 2026-06-30

This document audits SelahKeep logged-in navigation after Phases 0–5 and records the navigation/favicon changes from the focused nav audit.

## Summary

| Area | Decision |
|------|----------|
| Primary workspace | **Notes** (`/notes`) + **Boards** (`/kanban`) |
| Vault protection | **Vault** (`/vault/settings`) + conditional **Unlock vault** |
| Account authentication | **Account** (`/settings/account`) — package-owned security UI |
| Removed from primary nav | `Write`, `Devices`, `Recovery`, `My notes` label |
| Legacy vault routes | Linked from Vault settings (not primary nav) |
| Favicon / header mark | Purple **LTG** monogram — green envelope removed |

---

## Navigation inventory

| Current label | Route | Icon | Signed out | Signed in | Vault locked | Vault unlocked | Purpose | Action | Reason |
|---------------|-------|------|------------|-----------|--------------|----------------|---------|--------|--------|
| SelahKeep (brand) | `/` or `/notes` | AppMark | Yes | Yes | Yes | Yes | Product home | **Keep** | Consistent branding |
| Notes | `/notes` | — | No | Yes | Yes* | Yes | Main workspace | **Keep / rename** | Primary workspace; was "My notes" |
| Boards | `/kanban` | Kanban columns | No | Yes | Yes* | Yes | Standalone private Kanban boards | **Add** | Note-bound boards link from notes; standalone boards need a workspace destination |
| Write | `/notes/new` | — | No | Was yes | — | — | Quick compose | **Remove** | Notes page has create CTA; reduces clutter |
| Vault | `/vault/settings` | — | No | Yes | Yes | Yes | Vault behavior, legacy links | **Keep** | Vault protection settings |
| Devices | `/vault/devices` | — | — | Removed | — | — | Trusted devices removed | **Removed** | See `docs/TRUSTED_DEVICES_REMOVAL.md` |
| Recovery | `/vault/recovery` | — | No | Was yes | Yes | Yes | Legacy recovery code | **Move** | Legacy; link from Vault settings |
| Account | `/settings/account` | — | No | Yes | Yes | Yes | Auth, passkeys, 2FA, sessions | **Keep** | Package account security |
| Unlock vault | `/vault/unlock` | — | No | When locked (setup complete) | Yes | No | Unlock flow | **Keep (conditional)** | Only when vault setup is complete and UVK not in session |
| Set up vault | `/vault/setup` | — | No | When not configured | — | — | First-time setup | **Keep (conditional)** | Replaces unlock link when no vault |
| Continue setup | `/vault/setup` | — | No | When setup incomplete | — | — | Resume setup | **Keep (conditional)** | Replaces unlock link when setup incomplete |
| Lock vault | (action) | — | No | When unlocked | No | Yes | Lock in-memory vault | **Keep (conditional)** | Does not sign out |
| Sign out | (action) | — | No | Yes | Yes | Yes | End account session | **Keep** | Locks vault first |
| Vault status bar | — | — | No | Yes | Four states | Four states | State indicator | **Keep** | Global bar below header: `Vault not set up` / `Vault setup incomplete` / `Vault closed` / `Vault open` + countdown |

\*Notes and Vault settings show state-specific prompts; decrypted content requires `unlocked` status.

### Routes not in primary nav (by design)

| Route | Visible when | Purpose | Nav treatment |
|-------|--------------|---------|---------------|
| `/vault/setup` | Vault not initialized | First-time vault setup | Redirect from product pages; not a menu item |
| `/vault/unlock` | Vault locked | Unlock | Conditional link + direct URL |
| `/notes/new` | Signed in | Create note | From Notes page CTA |
| `/notes/[id]` | Signed in | Edit note | From Notes list |
| `/kanban/[boardId]` | Signed in | Board detail | From Boards list or note detail Kanban action |
| `/login`, `/register` | Signed out | Account auth | Public header only |

---

## Specific menu questions

1. **Main menu: Notes, Vault, or both?** — **Both.** Notes is the workspace; Vault is protection/settings.
2. **Vault Setup after vault exists?** — **No primary nav item.** Pages show setup prompts when `not_configured` or `setup_incomplete`.
3. **Vault Unlock when already unlocked?** — **No.** Shown only when setup is complete and vault is locked.
4. **Recovery phrase under Vault or Account?** — **Vault domain** (setup during `/vault/setup`). Account page links to Vault settings; legacy recovery code under Vault settings advanced section.
5. **Passkey vault unlock under Vault vs account passkeys under Account?** — **Yes.** Passkey vault unlock setup lives in Account security (`PasskeyVaultUnlockSetup`); account passkeys remain package-owned on the same page.
6. **TOTP only under account security?** — **Yes.** Package `SecuritySettingsPage`.
7. **Sessions only under account security?** — **Yes.** Package account settings.
8. **Account deletion under account settings?** — **Yes.** With vault deletion warning.
9. **Missing from nav?** — Nothing essential; legacy Devices/Recovery moved to Vault settings.
10. **Should not be visible?** — `Write`, top-level `Devices`, top-level `Recovery`, any `Letters` link.
11. **Mobile vs desktop consistent?** — **Yes.** Same four primary links; mobile groups Workspace / Vault protection / Account security.
12. **Old letter or green envelope identity?** — **Removed.** Header `AppMark` and `icon.svg` now use purple SK monogram.

---

## Final logged-in navigation structure

### Desktop (signed in)

```text
[SelahKeep]   Notes | Boards | Vault | Account           Sign out
─────────────────────────────────────────────────────────────────
[Vault status bar: setup / unlock / open + countdown / Lock now]
[Page content]
```

### Mobile (signed in)

```text
[SelahKeep]                                              Menu
─────────────────────────────────────────────────────────────────
[Vault status bar]
[Page content]

Menu →
  Workspace: Notes, Boards
  Vault protection: Vault
  Account security: Account
  Sign out
```

### Visibility rules

| Element | Rule |
|---------|------|
| Notes, Boards, Vault, Account | Always when signed in (header/mobile primary nav) |
| Vault status bar | Always when signed in (below header) |
| Unlock vault (bar CTA) | Signed in && vault locked |
| Lock now (bar CTA) | Signed in && vault unlocked |
| Sign out | Always when signed in (header) |

---

## Account security vs vault protection

| Concern | Where | Examples |
|---------|-------|----------|
| **Account security** (who can sign in) | `/settings/account` | Email, password, OAuth, account passkeys, TOTP, sessions, account deletion |
| **Vault protection** (who can decrypt notes) | `/vault/settings`, `/vault/unlock`, `/vault/setup` | Vault password, recovery phrase, unlock behavior, inactivity lock, legacy devices |

Account session does **not** unlock the vault. Navigation copy and grouping reinforce this split.

---

## Favicon / app icon decision

**Chosen:** Option B — purple **LTG** monogram in a rounded square (`#5b3a8c`).

**Removed:** Green sage envelope (`#4a6741`) from `AppMark` component.

**Files:**

- `src/app/icon.svg`
- `src/modules/ui/lib/brand-mark.ts`
- `src/modules/ui/primitives/app-mark.tsx` (renders shared `BRAND_MARK_SVG`)

**Metadata:** `src/app/layout.tsx` — title `SelahKeep`, description from `PRODUCT_TAGLINE`, `themeColor: #5b3a8c`.

---

## Implementation reference

- Nav config: `src/lib/navigation/logged-in-nav.ts`
- Nav UI: `src/components/layout/nav.tsx`, `src/components/layout/app-sidebar.tsx`, `src/components/layout/mobile-bottom-nav.tsx`
- Tests: `src/test/features/logged-in-navigation.test.tsx`, `src/test/unit/app-mark.test.ts`


## Experimental local capture

When explicitly enabled, Account links to AI Capture at /capture. The unlocked settings view uses the existing card and button styles, shows the destination account and requires explicit confirmation. Disabled by default. See [capture setup and release gates](../docs/CAPTURE_MCP.md).

## Capture in Admin

The Admin menu and overview link to the current owner’s personal `/capture` page when Capture is enabled and administrative access is present. Neither link prefetches the page or grants access to another vault. The public extension disclosure is at `/capture-privacy`.

Admin → Set up AI Capture opens `/admin/capture`. It explains store installation, the separate Mac companion, Codex registration, pairing and revocation. The guide never contacts the extension or requests notes. Open AI Capture leads to the separate personal review flow.

Account separates AI Capture from note and board integrations. The Capture card links to `/capture` and the shared guide at `/capture/setup`. Connection status reflects actions in the current session. Incoming response and Connected devices use explicit requests. Disabled tools have no card. Direct links to disabled sharing return to Account.

Below 480px the signed-in header keeps the brand mark and accessible product name while reserving space for the vault timer and menu. The link to notes has its own line in AI Capture.

## Automatic Capture and public home

The signed-out Stillness home pairs an illustrated journal with a local sample notebook, feature links and privacy FAQ. The demo uses fictional data. AI Capture offers manual review and an optional Automatic encrypted inbox for one account per Mac. Enroll while unlocked. The server accepts encrypted submissions while locked and the browser imports on unlock. Connected devices distinguishes manual and automatic credentials.

## SelahKeep Capture MCP

The public hero links to #mcp when Capture and API keys are enabled. A token-styled example shows manual and automatic delivery, the write-only boundary and setup and privacy links. This static section makes no API calls and leaves signed-in navigation unchanged.
