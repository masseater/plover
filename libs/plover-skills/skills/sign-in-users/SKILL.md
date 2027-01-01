---
name: sign-in-users
description: >
  Use when people must sign in to a plover app or a private app must be guarded: Cloudflare Access
  in front of an owner-only app, or plover's own login with email links and passkeys through the
  login option of pages(), MagicLinkLogin and LoginButton, loginBindings in the stack, and what the
  Worker answers when a private app has neither.
---

# sign-in-users

This skill exists to let an AI guard a private app and sign people in with the parts plover already has, so no app writes its own login.

## 前提

- <skill:@r_masseater/plover-skills#declare-plover-stack>
- <skill:@r_masseater/plover-skills#store-data-in-d1>

## A private app is always guarded

An app whose `visibility` in `plover()` is `"owner"` is guarded by its Worker. A request passes when it carries a valid Cloudflare Access token for the app, or, when the app uses plover's login, when it carries the session of an allowed person. With neither configured, the Worker answers every request with 403 and a message that names the fix. Requests to `localhost` are not checked, so `vp dev` and tests that open `127.0.0.1` need no login.

Each query and command also names who may call it with `access`, in a public app too. `ownerAccess()` admits the same callers as the guard of a private app, and `signedInAccess()` admits anyone signed in with plover's login. See <skill:@r_masseater/plover-skills#write-server-code>.

| Who signs in                                     | Use                                                                   |
| ------------------------------------------------ | --------------------------------------------------------------------- |
| Only the owner, in a browser or through an agent | Cloudflare Access through `@r_masseater/cloudflare-site/owner-access` |
| People whose email addresses the app lists       | plover's login                                                        |

## Cloudflare Access

Put the host behind the Access application that `ownerAccess` of `@r_masseater/cloudflare-site/owner-access` creates (or `ownerMcpAccess` for an MCP server). It shares its name with the `ownerAccess()` of `@r_masseater/plover`, which a query or command declares. Yield it in the stack and spread what it returns, `ACCESS_TEAM_DOMAIN` and `ACCESS_AUDIENCE`, into the `env` of the website. The Worker verifies the `Cf-Access-Jwt-Assertion` header against them.

```ts no-check
import { ownerAccess } from "@r_masseater/cloudflare-site/owner-access";
import { website } from "@r_masseater/plover/stack";

const access =
  yield * ownerAccess({ id: "Access", name: `${PREFIX}access`, host, loopbackClients: false });
return (
  yield *
  website("Web", {
    domain: host,
    env: { ...access, ...others },
    limits: { cpuMs: 100 },
  })
);
```

## plover's login

Name the page that holds the login parts in `pages()`. The Worker then serves Better Auth at `/_auth/*`, sends a signed-out person who asks for a page to that page with `?next=`, and answers other signed-out requests with 401.

An app that signs nobody in writes `optOut: { login: "<why>" }` in `plover()` instead, and its Worker carries no login code.

```ts no-check
export const app = pages(AppRoute, {
  pages: { SignIn: page(SignInPage, { head }), ... },
  login: { page: "SignIn" },
  ...
});
```

Place the parts from `@r_masseater/plover/login`. `MagicLinkLogin` emails a sign-in link; `LoginButton` with `action: "passkey"` signs in with a passkey, `"add-passkey"` registers one for the signed-in person, and `"sign-out"` signs out. Both show their text in the locale of the page.

```ts no-check
html.main.children(MagicLinkLogin(html), LoginButton(html, { props: { action: "passkey" } }));
```

On an `https` origin the session lives in `__Host-plover.*` cookies, which are `Secure`, `HttpOnly`, `SameSite=Lax` and bound to the host, and signing out answers with `Clear-Site-Data: "cache", "cookies", "storage"`.

A person first signs in with an email link, then adds a passkey on a page that shows `LoginButton` with `"add-passkey"`. Only addresses in `PLOVER_LOGIN_EMAILS` receive a link or pass the guard. Every allowed person passes `ownerAccess()`, and each has an id of their own, which the audit log records and `scopedD1Layer` keeps their rows under. Someone whose address leaves the list is signed out everywhere at the next request, `signedInAccess()` included.

Bind the login in the stack with `loginBindings`. It takes a D1 database migrated with `loginMigrations()`, the sender address and the allowed addresses as a redacted, comma-separated list, and adds a generated secret and the `send_email` binding of Cloudflare Email Service. The sender's domain must be onboarded to Email Service, and sending to any address needs Workers Paid.

```ts no-check
import { japanDatabase } from "@r_masseater/cloudflare-site/japan-database";
import { loginBindings, loginMigrations, website } from "@r_masseater/plover/stack";

const PLOVER_LOGIN_DB =
  yield * japanDatabase("Login", { migrations: loginMigrations(), name: Option.none() });
const login = yield * loginBindings({ database: PLOVER_LOGIN_DB, from: sender, emails });
return (
  yield *
  website("Web", {
    domain: host,
    env: { ...login, ...others },
    limits: { cpuMs: 100 },
  })
);
```

## Common mistakes

### HIGH: A private app with neither Access nor login

Every request gets 403. Bind `ACCESS_TEAM_DOMAIN` and `ACCESS_AUDIENCE`, or name a login page and bind `loginBindings`.

### HIGH: Checking the user in the screen only

The browser is not a boundary. The Worker's guard covers every page, query and command of a private app.

### MEDIUM: Testing the login on localhost

The guard does not check `localhost`. A browser test maps another host name to `127.0.0.1` and treats that origin as secure so passkeys work, as the login test of the plover-todo sample app does.
