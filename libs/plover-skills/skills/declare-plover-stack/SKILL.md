---
name: declare-plover-stack
description: >
  Use when a plover app needs a Cloudflare resource such as D1, R2, KV or a Queue, a second Worker
  for background work, a custom domain, Cloudflare Access in front of the app, or a secret: the
  Alchemy stack of the app, the env of its website, and how server code reads the bindings.
---

# declare-plover-stack

This skill exists to let an AI add a Cloudflare resource to a plover app with the official Alchemy API and the owner's account helpers, and read it in server code, without a plover wrapper.

plover owns the `*.server.ts` split, the HTTP routes derived from queries and commands, the Worker entry, prerendering, the Cloudflare limits and the tracing. Everything else on Cloudflare is the official Alchemy API, used directly. plover adds no binding layer and no wrapper for any resource.

The stack file `alchemy.run.ts` declares the resources. The website resource takes them as `env`, and each entry becomes a native binding of the app's Worker.

```ts no-check
import type { InferEnv } from "@alchemy.run/cloudflare";
import { japanDatabase } from "@r_masseater/cloudflare-site/japan-database";
import { tracedStackProps } from "@r_masseater/cloudflare-site/traced-providers";
import { website } from "@r_masseater/plover/stack";
import { Stack } from "alchemy";
import { Effect, Option } from "effect";

const web = Effect.gen(function* web() {
  const DB = yield* japanDatabase("Notes", { migrations: "./migrations", name: Option.none() });
  return yield* website("Web", { env: { DB }, limits: { cpuMs: 100 } });
});

export type WebEnv = InferEnv<typeof web>;

export default Stack(
  "notes",
  tracedStackProps(),
  Effect.gen(function* stack() {
    const { url } = yield* web;
    return { url };
  }),
);
```

## 前提

- <skill:@r_masseater/plover#start-plover-app>

## Read a binding in server code

Expose `env` from one module, such as `src/shared/env/index.server.ts`, typed with `WebEnv`. The proxy defers each read to the moment a request runs.

```ts no-check
import * as cf from "cloudflare:workers";

import type { WebEnv } from "../../alchemy.run.ts";

export const env = new Proxy({} as WebEnv, {
  get: (_, key) => cf.env[key as keyof typeof cf.env],
});
```

## Deploy with plover's settings

Create the website with `website` from `@r_masseater/plover/stack`, never with `Website.Vite`. It fixes what plover relies on: the compatibility date and flags that `vp dev` and the prerender run use, `notFoundHandling: "none"` so every address that is not a file reaches the Worker, which answers an unknown one with the app's 404 page and status 404, Workers Logs and Traces, and Logpush. Its props leave those out, so a stack cannot override them, and the build fails when `alchemy.run.ts` calls `Website.Vite` or `Website.StaticSite` itself.

`website` also creates what plover itself needs: a bucket for source maps and the D1 database `PLOVER_STATE`, named `<id>State`, where every isolate marks the commands and webhooks it ran so that none runs twice. plover ships its migrations and deletes old marks, so an app neither migrates nor reads it. Both stay when the stack is destroyed.

## Use the owner's account helpers

These come from `@r_masseater/cloudflare-site` and keep every app on the same decisions, so an app does not choose them again.

- `tracedStackProps()` gives the stack the providers that keep Worker traces and logs. Without it spans are produced and not stored.
- `japanDatabase` creates a D1 database whose primary is in Japan, and `japanBucket` creates an R2 bucket in Japan. Keep every resource in Japan.
- `ownerAccess` puts Cloudflare Access with the owner policy in front of a host. Do not let requests through with bypass policies, and let a service token through only with `ownerMcpAccess({ serviceToken: true })` on a host listed in `SERVICE_TOKEN_HOSTS` of [masseater/masseater.dev](https://github.com/masseater/masseater.dev).
- `appNamed` from `@r_masseater/workers-otel/app-name` checks that every resource name starts with the app name.

## Add a second Worker for work that is not a page

plover's Worker serves pages and the derived routes. A queue consumer, a cron or a workflow lives in its own Alchemy Effect Worker in the same stack, as the sibling skills show. The two Workers meet through bindings: the website binds the Queue or the Workflow to send work, and the second Worker consumes it. Give the second Worker `placement: japanPlacement()` from `@r_masseater/cloudflare-site/japan` and `workersDev: false`, so it runs in Japan and has no workers.dev address.

## Cost

Keep all Cloudflare usage within what the Workers Paid plan includes. Estimate and measure any new binding before and after it is used, and do not add pay-as-you-go usage above $0.10 a day without the owner's word.

## Common mistakes

### HIGH: Creating a resource that is not in Japan

Use the helpers above. A bare `D1.Database` or `R2.Bucket` is placed by Cloudflare, not by the owner's rule.

### HIGH: Reading `env` at module load

A binding exists only while a request runs. Read it inside a layer or an effect that runs per request, or through the proxy above.

### MEDIUM: Hand-writing a wrangler file

Alchemy generates the Worker's configuration from the stack. A `wrangler` file is a second source of truth.

This skill describes [`apps/portfolio/alchemy.run.ts`](https://github.com/masseater/portfolio/blob/832276652c1150e897e8525f4dbea629aab1eba1/apps/portfolio/alchemy.run.ts) and [`libs/cloudflare-site`](../../../cloudflare-site).
