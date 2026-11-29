---
name: declare-plover-stack
description: >
  Not implemented yet. Use when an app's server entry and its whole Cloudflare stack must be
  declared with plover: a website with API and background work, a backend-only app with no pages,
  the host or path, Cloudflare Access in front of everything, named secrets, and the local dev
  server that runs with no configuration.
metadata:
  purpose: >
    Let an AI create a deployable plover app, a website or a backend-only one, without writing any
    Cloudflare or Alchemy code.
  type: lifecycle
  library: "@masseater.dev/plover"
  library_version: "0.0.0"
requires:
  - start-plover-app
---

# declare-plover-stack

> Not implemented yet. This page is the target interface that the owner agreed on. The code below is the shape an app will write once plover supports it. Do not use it in an app until this note is gone.

One rule decides everything: everything that runs only on the server lives in a `*.server.ts` file, and plover finds every exported implementation there. It wires each one into the Worker, the infrastructure and the traces. No registration list exists, and no stack file changes when a job, cron, workflow, endpoint or upload is added.

## Declare the server

A website with an API and background work passes its pages. `layer` provides the services that implementations need, typed as `Needs`.

```ts no-check
export default Plover.server({
  pages: { root: TodosPage, routes: TodoRoute },
  layer: TodoStore.layer,
});
```

A backend-only app, with an API, jobs, crons and workflows, leaves `pages` out.

```ts no-check
export default Plover.server({ layer: Layer.empty });
```

`entry.client.ts` exists only when pages exist, and it is unchanged.

## Declare the stack

```ts no-check
export default Plover.stack({
  name: "todo",
  host: "todo.masseater.dev",
  access: "owner",
  secrets: { OPENROUTER_API_KEY: Plover.secret("openrouter") },
});
```

- `host` is a domain, or `{ paths: ["/todo/*"] }` to serve under another site.
- `access: "owner"` puts Cloudflare Access with the owner policy in front of everything.
- `secrets` names every secret the app reads. A secret that is read but not named fails at startup.
- `auth: "passkey"` turns on sign-in. The sign-in skill covers it.

Apps never import `@alchemy.run/*` or `cloudflare:workers`. The runtime underneath is the Effect-native Workers runtime of Alchemy v2, and plover hides it.

## Platform defaults

These are decided, and an app does not set them.

- Placement in Japan, and a D1 database in Japan.
- One queue and one dead-letter queue per app.
- Cron schedules written in JST.
- Only the usage that the Workers Paid plan includes.
- Traces and logs are always kept.

## Local dev

`vp dev` runs the Worker in workerd with local D1 (migrated and seeded), KV, R2, queues, Durable Objects and Workflows, with no configuration. `/_plover/dev` lists the app's jobs, crons and workflows and runs any of them by hand.

## The promise

An AI that has this skill can create a deployable plover app, web or backend-only, without writing any Cloudflare or Alchemy code.
