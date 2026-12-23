# Module Boundaries — SelahKeep

The root bootstrap can rule out credentials by header absence only. Auth forms consume package overrides via the server auth layout. Only the admin branch of the proxy imports the database client. See [public database access](PUBLIC_DATABASE_ACCESS.md).

**Status:** Phases 0–5 complete. Active domain: **notes + vault**.

This project uses a **modular monolith** under `src/modules/`. See also `docs/UTILITY_EXTRACTION_INVENTORY.md`.

## Modules

| Module | Responsibility |
|--------|----------------|
| `vault` | User Vault Key, explicit unlock (password, recovery phrase, portable passkey), recovery code/PRF envelopes (legacy reads) |
| `notes` | Encrypted note CRUD (metadata, body, per-note keys) |
| `email` | SMTP/console provider core (account emails via `@tgoliveira/secure-auth`) |
| `audit` | Audit events, persistence, sanitization |
| `rate-limit` | Rate limit adapters and policies |
| `security` | Logger/redaction, plaintext rejection, AAD policies |
| `integrations` | User MCP integrations, scoped grants, Bearer token auth for `/api/integrations/mcp/*` |
| `ui` | Domain-neutral primitives only |

**Account authentication** (login, register, OAuth, 2FA, sessions, account passkeys, password flows) is **not** a local module — see `src/lib/secure-auth.ts` and [`docs/AUTH_RESET_TO_SECURE_AUTH.md`](./AUTH_RESET_TO_SECURE_AUTH.md).

Application-state orchestration is also a boundary, not a new domain module. `src/lib/app-bootstrap.ts` may compose server-only package/services data into a non-secret snapshot. `src/lib/application-state/` may contain consumer-neutral ownership and synchronous cleanup utilities, but it must not decrypt content, access repositories, or absorb product resource state. UI consumers combine those tokens with vault-core leases as specified in [`TDR_DETERMINISTIC_APPLICATION_STATE.md`](./TDR_DETERMINISTIC_APPLICATION_STATE.md).

## Critical distinctions

```text
account authentication ≠ vault decryption
account sessions ≠ vault unlock
TOTP ≠ vault recovery
password reset ≠ vault recovery
passkey account login ≠ portable vault grant ≠ vault session installation
```

## Allowed dependency direction

```text
ui, security, email, audit, rate-limit
  -> vault, notes (product)
```

Product modules may use `src/lib/crypto-client` (notes) and `src/modules/vault` (vault unlock/setup via `@tgoliveira/vault-core`). They must not import `@tgoliveira/secure-auth/server`.

## Forbidden (enforced in tests)

- Reintroducing `src/modules/letters` or `/api/letters`
- `ui` importing database clients or product note plaintext paths
- Competing local auth modules (`src/modules/auth`, etc.)
- Utility modules importing note plaintext handling outside crypto-client

## Reusable vs product-specific

**Internally reusable:** email, audit, rate-limit, security, ui utilities

**Product-specific:** `@tgoliveira/vault-core` integration (`src/modules/vault/`), notes crypto, SelahKeep copy, encrypted vault index

## Legacy import paths

Shims under `src/server/services` and `src/lib/*` re-export from `src/modules/*` where applicable. New code should prefer `@/modules/*` public APIs.

## Historical modularization ADR

Modularization strategy is reflected in this document and `ARCHITECTURE.md` (historical ADR-004 removed from the repo).


## Experimental local capture

The optional local stdio tool hands a response to a native companion and an unlocked browser for review. It has no read surface. SecureAuth personal keys authorize only a digest. Session-bound ciphertext creation uses the integrations service and repositories independently of legacy grants. See [capture setup and release gates](../docs/CAPTURE_MCP.md).

The server bootstrap derives the sharing flag from `integrationsEnabled()`. The settings route checks the same flag before mounting the sharing client in `src/features/integrations`. The separate Capture layout gates review and setup on both Capture and SecureAuth API keys. Admin and Account reuse the guide in `src/features/capture`.

For disabled sharing, the proxy redirects GET and HEAD after the pending 2FA gate and before the vault shell. The server page also guards access.

## Automatic Capture and public home

POST /api/integrations/capture/{action} supports authenticated enroll (envelope digest), native redeem (single-use code and wrapped recipient), deposit (SecureAuth device bearer and sealed JWE), pending (session, one owned envelope) and import (session, encrypted bundle). Only the Mac and unlocked browser process private text. The service and inbox repository enforce destination ownership. The database transaction consumes the envelope and writes note, version and encrypted index together. Bootstrap includes inbox eligibility in the account query. No idle polling or assistant retrieval endpoint.

## Live Capture delivery on Mac

The signal.mjs writer and native/events.swift observer are separate from credential management. Extension worker inbox-v1 ports carry only ready and inbox events. The React import controller treats these as hints and uses the existing lease-bound API and crypto client.
