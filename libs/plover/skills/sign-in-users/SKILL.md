---
name: sign-in-users
description: >
  Use when people must sign in to a plover app with passkeys, and when server
  code must be restricted to signed-in users: the auth option of the stack, the current-user
  service, the sign-in pages, sessions and rate limiting.
metadata:
  purpose: >
    Let an AI make an app that people sign in to, and restrict any server code to signed-in users
    with one line.
  type: core
  library: "@masseater.dev/plover"
  library_version: "0.0.0"
requires:
  - declare-plover-stack
  - store-data-in-d1
---

# sign-in-users

## Turn it on

```ts no-check
Plover.stack({ name: "todo", host: "todo.masseater.dev", auth: "passkey" });
```

`auth: "passkey"` turns on Better Auth with passkeys, sessions in D1, the sign-in pages under `/_auth`, rate limiting on sign-in, and the current-user service. Session cookies are `SameSite=Lax; Secure; HttpOnly`.

## Restrict server code

```ts no-check
const user = yield * CurrentUser;
const maybeUser = yield * CurrentUser.optional;
```

`CurrentUser` fails with `Unauthorized` when nobody is signed in. An RPC command or an endpoint that yields it without a session answers 401, and a page route shows the sign-in page. `CurrentUser.optional` returns nothing instead of failing.

## The promise

An AI that has this skill can make an app that people sign in to, and restrict any server code to signed-in users with one line.
