# Auth reset to `@tgoliveira/secure-auth`

The login route passes the exact server query step=password to SecureAuth 0.16.3 with twoStep and autoSubmitSavedLogin. SessionProvider receives the bootstrap session, including null for visitors and pending OAuth MFA without vault ownership. SecureAuth owns CAPTCHA, autofill timing, confirmation, passkeys and backup codes. No SelahKeep code stores login drafts.

Branch: `main` (Phase 0 complete) · **Current pinned version:** `0.16.3` (see `package.json`)

> **Portable-vault amendment (2026-07-29):** The auth ownership reset remains current. The PRF
> vault routes and post-login hook described in historical tables below are superseded by
> [`PORTABLE_PASSKEY_VAULT.md`](./PORTABLE_PASSKEY_VAULT.md). Account login never unlocks the
> vault. After a fully authenticated/TOTP-complete session, secure-auth may issue an exact-
> credential, UV-required, single-use portable grant for an explicit broker operation.

## Goal

Remove competing local auth/account implementation. Keep thin `@tgoliveira/secure-auth` integration and preserve **notes / vault** product functionality.

## Removed (local competing auth)

| Area | Removed |
|------|---------|
| Modules | `src/modules/auth/**`, `account/**`, `sessions/**`, `two-factor/**`, `passkeys/**` (account paths) |
| Services | `account-service`, `passkey-account-service`, `passkey-login-service` shims |
| Client | `src/features/passkey/sign-in-with-passkey.ts`, `src/lib/secure-auth/react-client.ts` shim |
| UI | `src/components/auth/**`, `src/components/settings/**` (package React components replace these) |
| Policies | local TOTP/backup-code/two-factor-secret-crypto, login-request-context, OAuth provider local impl, **local `password-hashing` (bcrypt)**, **local `password-policy` module** (package owns policy) |
| Tests | local auth route/service/OAuth/TOTP/settings tests; `password-hashing.test.ts` |
| Next config | `@tgoliveira/secure-auth/react/client` webpack/turbopack alias |

## Preserved (product)

| Area | Notes |
|------|-------|
| Notes | pages, API, crypto-client, services, repositories |
| Vault | init/status, recovery phrase, portable broker mappings, legacy PRF compatibility reads |
| Vault passkeys | Portable mappings and direct browser-to-broker operations; legacy `/api/passkeys/**` reads during cutover |
| Vault passkey unlock | Explicit portable grant + broker receipt after account sign-in |
| Enable vault on account passkey | Portable enrollment from `/vault/settings`; no new PRF envelope writes |
| Session guards | `src/lib/auth/session.ts` using `secureAuth.getServices().getAuthOptions()` |
| Crypto | `src/lib/crypto-client/**` |

## Package-provided features (thin integration)

| Concern | App wiring |
|---------|------------|
| Composition root | `src/lib/secure-auth.ts` → `createSecureAuth` |
| DB | `src/lib/secure-auth-db.ts`, `src/lib/secure-auth-schema.ts` |
| Env | `src/lib/env/secure-auth-from-env.ts` |
| Email | `src/lib/email-provider.ts` + templates in `secure-auth.ts` |
| UI provider | `SecureAuthProviders` + `secureAuthUiPublicConfig` in root layout |
| API routes | `export const POST = secureAuth.routes.*.POST` delegates |
| Auth pages | thin wrappers importing `@tgoliveira/secure-auth/react` pages |
| Account settings | `AccountSettingsPage` wrapper with vault recovery footer links |
| NextAuth | `secureAuth.routes.nextAuth` catch-all |

Package owns: login, register, OAuth, account passkey sign-in, 2FA, password flows, sessions, account deletion.

## Vault passkey vs account passkey

| Flow | Owner |
|------|-------|
| Account passkey sign-in | **Package** (`passkeyLoginOptions`, `passkeyLoginVerify`, package `signInWithPasskey`); optional app hook runs only after final authentication |
| Account passkey management (list/register/delete) | **Package** (`passkeysList`, `passkeyRegister`, `passkeyById`) |
| Explicit vault passkey unlock | **Product + packages** (secure-auth grant, direct broker call, vault-core unwrap, app receipt finalization) |
| Legacy recovery passkey authenticate | **Product** compatibility read (`/api/passkeys/**`, `passkeyService`) |
| Enable vault unlock on existing account passkey | **Product + packages** portable enrollment; broker holds the encrypted envelope |
| Enable account sign-in on a vault-only passkey | **Package** (`passkeyEnableSignIn`; exact credential + UV verification) |

### Historical PRF integration (superseded)

The following bullets describe the prior design and must not be used for new implementation:

- Optional account-login vault unlock is fail-open for account authentication, runs only after the final session, and keeps PRF output browser-only.
- The login-options route stays a pure package delegate. A server-only package callback adds the
  vault-core-built public PRF input only for an eligible credential in secure-auth's resolved
  allow-list.
- `action_required` is an authenticated post-login outcome: PRF absence or candidate `no_match`
  redirects to explicit vault unlock; it never converts successful account authentication into a
  login failure.
- Shared `passkey_credentials` table: package writes sign-in credentials; product writes vault flags/envelopes. Migration `0023` provides the shared counter revision required by both verification paths.

## Database

- Auth tables: owned by `@tgoliveira/secure-auth` `authSchema`, wired through `secure-auth-db.ts` (shared Drizzle client).
- **Do not drop** letter, vault, trusted device, recovery envelope tables or user FKs.
- **Migration decision:** keep existing combined schema; run `npm run db:migrate` for package migrations. No letter/vault table drops in this reset.
- `login-token-repository` remains read-only for product vault unlock against `user_two_factor_login_tokens`.

## Allowed wrappers (kept)

- `src/lib/secure-auth.ts` (minimal bootstrap + email templates)
- `src/lib/secure-auth-db.ts`, `src/lib/secure-auth-schema.ts`
- `src/lib/env/secure-auth-from-env.ts`
- `src/lib/email-provider.ts`
- `src/lib/auth/session.ts`, `src/lib/auth/sign-out-client.ts` (package delegate)
- `src/lib/account-auth-messages.ts` (vault note copy for emails)

## Guard test

`src/test/security/no-local-auth-implementation.test.ts` — forbidden paths absent; auth routes delegate to `secureAuth.routes`.

## Validation

```bash
npm install
npm run lint
npm run test
npm run test:coverage
npm run build
npm run dev   # confirm http://localhost:3001/ loads
```

## Phase 0 status

**Complete on `main`.** Account/auth is owned exclusively by `@tgoliveira/secure-auth` (currently `0.10.2`). Guard tests: `no-local-auth-implementation.test.ts`, `secure-auth-delegate-routes.test.ts`, `secure-auth-env-and-imports.test.ts`.

## Enpass maintenance checklist

- Run npm run validate. Tests simulate the initial HTML, session, saved email, MFA inputs and native submit. They do not certify a real extension.
- For a separately authorized browser acceptance test, use a disposable Firefox profile, trusted HTTPS with one stable host and port for callbacks and WebAuthn, and one matching Enpass item. Unlock Enpass and enable autofill on load, sign-in after fill, automatic OTP and passkey management.
- With email filled, hover over the passkey button for eight seconds. Confirm the password screen stays hidden. Choose and confirm the passkey. Check for a fresh MFA document, no password POST, one verification and arrival at the configured destination without a manual reload.
- Repeat with a saved password and simulated OAuth return. Check the username belongs to the current challenge, including when an unrelated credentials draft exists. Check that a six-digit OTP beginning with zero is preserved. Account sign-in must leave the vault locked.
- Check manual recovery after a rejected code, backup code entry, CAPTCHA and required confirmations. Never capture credentials, cookies, codes or private content in test artifacts.

- On SecureAuth 0.16.3, wait for password autofill after Continue. Without focusing the password field, hover over the passkey button for eight seconds, then confirm the passkey. Require one successful verification, no password POST, one MFA and a signed-out landing page after logout. Repeat after selecting the same saved item. Check unattended password submission after the additional six-second delay.

### SecureAuth 0.16.2 acceptance — 2026-12-23

The isolated Firefox and Enpass run used the official npm release, matching the local lockfile integrity. Seven logins reached the protected home with seven MFA submissions and seven sign-outs. Each sign-out stayed on the public home for at least ten seconds.

- Password autofill succeeded. Selecting the same suggested item with the email already filled, hovering over passkey for eight seconds and choosing Continue also succeeded twice consecutively in fresh tabs. Continue was visible and the password field remained hidden before both clicks.
- Passkey succeeded after autofill and after manual selection with eight seconds of hover. A third passkey login succeeded after explicitly advancing to the visible password step. No password POST occurred in any passkey flow.
- Only the OAuth provider was simulated in the isolated build. The callback, pending session, Enpass TOTP and session upgrade ran through the real authentication stack. The test provider was removed afterward.

For regressions, distinguish steps by Continue and password visibility. A passkey button appears on both. The manual test clicked the matching suggestion. An unchanged email alone cannot prove that Enpass applied the selection internally.
