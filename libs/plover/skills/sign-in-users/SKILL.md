---
name: sign-in-users
description: >
  Use when people must sign in to a plover app and when server code must know who is calling:
  Cloudflare Access in front of an owner-only app, the owner passkey package, or Better Auth with
  passkeys and D1 for an app that has its own users, and reading the session in server code.
metadata:
  purpose: >
    Let an AI choose the right sign-in for an app and wire it with the official pieces, so server
    code checks a user in one place.
  type: core
  library: "@masseater.dev/plover"
  library_version: "0.0.0"
requires:
  - declare-plover-stack
  - store-data-in-d1
sources:
  - "masseater/masseater.dev:libs/owner-auth/AGENTS.md"
---

# sign-in-users

plover adds no authentication. Pick the sign-in by who uses the app, and read the result in server code.

## Pick by who uses the app

| Who signs in                                     | Use                                                             |
| ------------------------------------------------ | --------------------------------------------------------------- |
| Only the owner, in a browser or through an agent | Cloudflare Access with the owner policy, through `ownerAccess`  |
| Only the owner, who also writes through passkey  | The owner-auth workspace, which wraps Better Auth with passkeys |
| People who have their own accounts               | Better Auth with passkeys and the D1 database of the app        |

Never let requests through Access with service tokens or bypass policies. An agent gets in with the owner's login through the credential broker.

## Owner only

Put the host behind `ownerAccess` in the stack. Nothing else is needed, because requests that reach the Worker are already the owner's. Read the verified identity from the request in server code when the app needs it.

## An app with its own users

Better Auth runs on D1 with the passkey plugin from `@better-auth/passkey`. Its `auth.handler(request)` serves `/api/auth/*`, so mount it in a Worker routed on the same host. The session cookie is then first-party, and the app's query and command calls carry it.

```ts no-check
import { passkey } from "@better-auth/passkey";
import { betterAuth } from "better-auth";

export const createAuth = (db: D1Database, secret: string) =>
  betterAuth({ database: db, secret, plugins: [passkey()] });
```

The auth secret is a `Config.Redacted` bound in the stack. Auth tables come from Better Auth's schema and are applied as ordinary D1 migrations.

## Read the user in server code

Read the session from the request headers in one function, and fail with a typed `Unauthorized` error that the declaration names. Every query or command that needs a user calls that one function, so a missing check is visible in review.

```ts no-check
export class Unauthorized extends Schema.TaggedErrorClass<Unauthorized>()("Unauthorized", {}) {}
```

## Rules

- Keep session cookies `Secure`, `HttpOnly` and `SameSite=Lax`.
- Rate limit sign-in attempts.
- Check the Origin of every request that changes data.
- Never put a session token or a secret in a typed error.

## Common mistakes

### HIGH: Checking the user in the screen only

The browser is not a boundary. Check in the `*.server.ts` implementation.

### HIGH: Serving the auth handler on another host

The session cookie then belongs to that host, and the app does not see it.
