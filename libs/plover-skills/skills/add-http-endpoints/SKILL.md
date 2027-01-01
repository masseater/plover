---
name: add-http-endpoints
description: >
  Use when a plover app must serve HTTP to something other than its own browser, such as a webhook,
  a public JSON API or an OAuth callback: routes on the effect/http HttpRouter passed as the http
  option of server, body validation with Schema, typed failures answered as responses, and a
  schema-first effect/http-api in a second Worker when callers want a contract.
---

# add-http-endpoints

This skill exists to let an AI add an HTTP endpoint beside the pages and the derived routes with the official Effect HTTP router, and keep the app's own screens on queries and commands.

plover serves the pages and the `<base>_api` routes for the app's own screens. Anything else that speaks HTTP is a route on the official `effect/http` router. `server` takes it as `http`, and it runs beside the pages and the `<base>_api` routes in the same Worker. A screen never calls these routes, because `<base>_api` already carries every query and command with the same types.

## 前提

- <skill:@r_masseater/plover-skills#write-server-code>

## Add a route

`http` is a layer that adds routes to `HttpRouter`. It may use any service that `layer` provides.

```ts no-check
import { Effect, Layer } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";

export const todosApi = Layer.effectDiscard(
  Effect.gen(function* routes() {
    const router = yield* HttpRouter.HttpRouter;
    const store = yield* TodoStore;
    yield* router.add(
      "GET",
      "/api/todos",
      store.list.pipe(Effect.flatMap(HttpServerResponse.json), Effect.orDie),
    );
  }),
);

export const worker = server({ http: todosApi, layer: TodoStore.layer });
```

Services are resolved when the layer is built, and a route handles its own errors. An error that escapes a route is not answered as a typed failure, so turn each failure into a response or end it with `Effect.orDie`, which answers a 500 with no detail.

## Serve a web handler

A library that answers with `(request: Request) => Promise<Response>`, such as an auth library or an MCP server, is mounted with `webRoutes`. Each endpoint lists its methods, its path and the handler. A rejected promise answers a 500.

```ts no-check
import { webRoutes } from "@r_masseater/plover/worker";

export const authApi = webRoutes([
  { methods: ["GET", "POST"], path: "/api/auth/*", serve: (request) => auth.handler(request) },
  { methods: ["GET", "POST", "DELETE"], path: "/mcp", serve: serveMcp },
]);
```

## Validate the body

Decode the body with a schema before the handler trusts it. A body that does not match fails with a `SchemaError`, which the route turns into a 400.

```ts no-check
import { Schema } from "effect";
import { HttpServerRequest, HttpServerResponse } from "effect/http";

const PaymentEvent = Schema.Struct({ type: Schema.String, id: Schema.String });

yield *
  router.add(
    "POST",
    "/hooks/payments",
    Effect.gen(function* handle() {
      const event = yield* HttpServerRequest.schemaBodyJson(PaymentEvent);
      yield* recordPayment(event);
      return HttpServerResponse.empty({ status: 204 });
    }).pipe(
      Effect.catchTag("SchemaError", () =>
        Effect.succeed(HttpServerResponse.empty({ status: 400 })),
      ),
      Effect.orDie,
    ),
  );
```

## Verify a webhook

`verifiedWebhook({ secret })(handle)` is the whole handler of a route that receives Standard Webhooks. It runs `handle({ id, body })` only when `webhook-signature` signs `webhook-id.webhook-timestamp.body` with the `whsec_` secret and the timestamp is within five minutes. Decode `body` with the schema. It does not read a service's own signature, such as `stripe-signature`: check that with the service's SDK.

```ts no-check
import { verifiedWebhook } from "@r_masseater/plover/security";

const secret = yield * Config.Redacted("HOOK_SECRET");

yield *
  router.add(
    "POST",
    "/hooks/payments",
    verifiedWebhook({ secret })(({ id, body }) =>
      decodeEvent(body).pipe(Effect.flatMap((event) => recordPayment(id, event))),
    ).pipe(Effect.orDie),
  );
```

The sender repeats a webhook until it gets a 2xx answer. plover marks each id in `PLOVER_STATE` for 30 days and answers for you:

| Status | When                                                                     |
| ------ | ------------------------------------------------------------------------ |
| 204    | `handle` succeeded, now or for an earlier delivery of the same id        |
| 400    | A header is missing, the timestamp is too old, or the signature is wrong |
| 409    | An earlier delivery of the same id is still being handled                |
| 503    | The mark could not be written, so `handle` did not run                   |

A failing `handle` leaves no mark, so the next delivery runs it again. `handle` has 30 seconds; put longer work into a queue or a workflow. When Cloudflare stops the Worker in the middle, the next delivery after a minute runs `handle` again, so write to D1 through `atomicallyOnce(drizzle)(id, writes)` where a second write would do harm.

## Call another service

Server code that calls another service provides `safeHttpClient({ timeout, maxBytes, hosts })` over `FetchHttpClient.layer`. `hosts` lists the hosts it may call, or is `"user-supplied"` when a caller or a stored row gives the URL. It refuses plain http, loopback, private, link-local and cloud metadata hosts, IPv6 addresses that stand for an IPv4 one, address ranges kept for tests and protocols, unlisted hosts, redirects, answers of more than `maxBytes`, and answers that are not complete within `timeout`. It reads the whole answer before it hands it on, so it does not fit an answer that is read as a stream. After five failures in a row, a 5xx or a refused answer, it stops calling that host for 30 seconds and fails at once. Then one request tries the host again, and the others go on only after it succeeds.

`<base>_subprocessors.json` lists every outside origin the pages load, from `csp`, and every host a `safeHttpClient` lists, for the privacy page.

## Send mail and other notices

`@r_masseater/plover/compliance` separates `transactionalNotice` from `marketingNotice`, and a marketing notice cannot be built without an `https` unsubscribe address; it carries `List-Unsubscribe` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` of RFC 8058. Provide `notifierLayer(send)` and send through `Notifier`. Unless the Worker's `PLOVER_DELIVERY` is `live`, set only in the production stack, notices stay in the Worker and are logged instead of sent.

## Retire a route

A public app lists in `visibility.routes` every route path it has published, in the `plover()` call of `vite.config.ts`. The type check fails when the app serves a path that the list leaves out, and when the list holds a path the app no longer serves until `visibility.redirects` maps it to where it moved or `visibility.gone` lists it. The Worker answers a redirect with 308 and a gone path with a 410 problem. The catch-all `/*` is not listed.

Pass each answer of a route that callers must stop using through `retiring({ deprecatedAt, sunsetAt, link })`, which adds the `Deprecation` and `Sunset` headers and a link to what replaces it.

## When callers want a contract

A caller that is not an Effect program and wants typed clients and an OpenAPI document needs `effect/http-api`. Declare the API as a plain value that the server and every client import, and serve it from its own Alchemy Worker of the same stack, as the Alchemy Effect HTTP guide shows. `HttpApiBuilder.layer` needs the file system, path and platform services that the `http` option does not provide.

## Rules

- Verify a webhook with `verifiedWebhook` before the handler trusts the payload. A schema proves the shape, not the sender.
- Fetch a URL that a caller or a stored row supplied only through `safeHttpClient`.
- Answer a failure that the caller can act on with its status. A defect answers a 500 with no detail.
- Keep the route behind Cloudflare Access when only the owner calls it.

## Common mistakes

### HIGH: Adding a fetch call or a route for the app's own screens

`<base>_api` already carries every query and command. A second route is a second source of truth for the same types.

### HIGH: Trusting a webhook body without checking its signature

A schema proves the shape, not the sender.

### HIGH: Fetching a caller's URL with the plain HTTP client

The Worker can then be made to read internal addresses. Provide `safeHttpClient`.

### MEDIUM: Letting a typed error escape a route

A route is not a query or command handler. Catch the error and answer it, or the caller sees a 500.

This skill describes [`apps/plover-todo/src/todo/todos-api.ts`](../../../../apps/plover-todo/src/todo/todos-api.ts), [`libs/plover-worker/src/serve-worker/worker.ts`](../../../plover-worker/src/serve-worker/worker.ts) and [`libs/plover-worker/src/security`](../../../plover-worker/src/security).
