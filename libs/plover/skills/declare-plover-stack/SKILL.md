---
name: declare-plover-stack
description: >
  Use when a plover app needs a Cloudflare resource such as D1, R2, KV or a Queue, a second Worker
  for background work, a custom domain, Cloudflare Access in front of the app, or a secret: the
  Alchemy stack of the app, the env of its website, and how server code reads the bindings.
metadata:
  purpose: >
    Let an AI add a Cloudflare resource to a plover app with the official Alchemy API and the
    owner's account helpers, and read it in server code, without a plover wrapper.
  type: lifecycle
  library: "@masseater.dev/plover"
  library_version: "0.0.0"
requires:
  - start-plover-app
sources:
  - "masseater/masseater.dev:apps/portfolio/alchemy.run.ts"
  - "masseater/masseater.dev:infra/cloudflare-account/AGENTS.md"
---

# declare-plover-stack

plover owns the `*.server.ts` split, the HTTP routes derived from queries and commands, the Worker entry, prerendering, the Cloudflare limits and the tracing. Everything else on Cloudflare is the official Alchemy API, used directly. plover adds no binding layer and no wrapper for any resource.

The stack file `alchemy.run.ts` declares the resources. The website resource takes them as `env`, and each entry becomes a native binding of the app's Worker.

```ts no-check
import { Website } from "@alchemy.run/cloudflare";
import type { InferEnv } from "@alchemy.run/cloudflare";
import { japanDatabase } from "@masseater.dev/cloudflare-account/japan-database";
import { tracedStackProps } from "@masseater.dev/cloudflare-account/traced-providers";
import { compatibility } from "@masseater.dev/plover/stack";
import { Stack } from "alchemy";
import { Effect, Option } from "effect";

const web = Effect.gen(function* web() {
  const DB = yield* japanDatabase("Notes", { migrations: "./migrations", name: Option.none() });
  return yield* Website.Vite("Web", {
    compatibility: { date: compatibility.date, flags: [...compatibility.flags] },
    env: { DB },
  });
});

export type WebEnv = InferEnv<typeof web>;

export default Stack(
  "notes",
  tracedStackProps,
  Effect.gen(function* stack() {
    const { url } = yield* web;
    return { url };
  }),
);
```

## Read a binding in server code

Expose `env` from one module, such as `src/shared/env/index.server.ts`, typed with `WebEnv`. The proxy defers each read to the moment a request runs.

```ts no-check
import * as cf from "cloudflare:workers";

import type { WebEnv } from "../../alchemy.run.ts";

export const env = new Proxy({} as WebEnv, {
  get: (_, key) => cf.env[key as keyof typeof cf.env],
});
```

## Deploy with plover's compatibility settings

Pass `compatibility` from `@masseater.dev/plover/stack` to the website. It holds the compatibility date that `vp dev` and the prerender run use, and `global_fetch_strictly_public`. Without it the deployed Worker runs on another date than the one the app was tested on. `authSite` already passes it. Do not add `nodejs_compat`: Cloudflare turns it on by the date and rejects it as a flag.

## Use the owner's account helpers

These keep every app on the same decisions, so an app does not choose them again.

- `tracedStackProps` gives the stack the providers that keep Worker traces and logs. Without it spans are produced and not stored.
- `japanDatabase` creates a D1 database whose primary is in Japan, and `japanBucket` creates an R2 bucket in Japan. Keep every resource in Japan.
- `ownerAccess` puts Cloudflare Access with the owner policy in front of a host. Do not let requests through with service tokens or bypass policies.
- The app-name helper checks that every resource name starts with the app name.

## Add a second Worker for work that is not a page

plover's Worker serves pages and the derived routes. A queue consumer, a cron or a workflow lives in its own Alchemy Effect Worker in the same stack, as the sibling skills show. The two Workers meet through bindings: the website binds the Queue or the Workflow to send work, and the second Worker consumes it. Give the second Worker `placement: JAPAN_PLACEMENT` from the account helpers and `workersDev: false`, so it runs in Japan and has no workers.dev address.

## Cost

Keep all Cloudflare usage within what the Workers Paid plan includes. Estimate and measure any new binding before and after it is used, and do not add pay-as-you-go usage above $0.10 a day without the owner's word.

## Common mistakes

### HIGH: Creating a resource that is not in Japan

Use the helpers above. A bare `D1.Database` or `R2.Bucket` is placed by Cloudflare, not by the owner's rule.

### HIGH: Reading `env` at module load

A binding exists only while a request runs. Read it inside a layer or an effect that runs per request, or through the proxy above.

### MEDIUM: Hand-writing a wrangler file

Alchemy generates the Worker's configuration from the stack. A `wrangler` file is a second source of truth.
