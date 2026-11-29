---
name: add-http-endpoints
description: >
  Not implemented yet. Use when a plover app must serve HTTP to something other than its own
  browser: a webhook, a public JSON API or an OAuth callback, declared with Effect HttpApi and
  implemented in a *.server.ts file, with validated requests, problem+json errors, CSRF checks and
  security headers.
metadata:
  purpose: >
    Let an AI add a validated webhook or public API endpoint with one definition and one
    implementation, secure by default.
  type: core
  library: "@masseater.dev/plover"
  library_version: "0.0.0"
requires:
  - write-server-code
---

# add-http-endpoints

> Not implemented yet. This page is the target interface that the owner agreed on. The code below is the shape an app will write once plover supports it. Do not use it in an app until this note is gone.

The app's own screens call the server over Effect RPC. Anything else that needs a URL uses `effect/http-api`: webhooks, public JSON APIs and OAuth callbacks.

## Declare it

```ts no-check
export class StripeHooks extends HttpApiGroup.make("stripe").add(
  HttpApiEndpoint.post("event", "/hooks/stripe", { payload: StripeEvent, success: Schema.Void }),
) {}
```

## Implement it

```ts no-check
export const StripeHooksLive = Endpoint.implement(StripeHooks, (handlers) =>
  handlers.handle("event", ({ payload }) => RecordPayment.enqueue(payload)),
);
```

## What plover does with no app code

- Composes every group into one `HttpApi` and serves `/_api/openapi.json`.
- Validates each request against the schemas.
- Answers failures as `application/problem+json` (RFC 9457), and turns a defect into a 500 problem with no details.
- Checks `Origin` and `Sec-Fetch-Site` on every request that is not a GET, which is the CSRF defence.
- Sets security headers on every response.
- Traces every endpoint.

## The promise

An AI that has this skill can add a validated webhook or public API endpoint with one definition and one implementation.
