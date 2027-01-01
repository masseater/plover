---
name: check-worker-startup
description: >
  Use when a Cloudflare Worker that Alchemy bundles from its `main` file, such as a cron, queue
  consumer, API or MCP server, must be proven to start before it is deployed. Covers workerStarts
  and effectWorkerStarts of @r_masseater/kelvorin/startup and why importing the entry in a test
  or building it proves nothing.
---

# check-worker-startup

This skill exists to let an AI catch in a test the Worker that builds but throws while it loads, because Cloudflare refuses such a Worker only at deploy.

Alchemy bundles the file in `main` with its own tree shaking and minification. A side effect it drops, a CommonJS package that needs another module first, or an API that workerd lacks breaks that bundle and nothing else.

## Setup

```sh
vp add -D @r_masseater/kelvorin @alchemy.run/cloudflare-runtime @distilled.cloud/cloudflare @effect/platform-node @effect/platform-node-shared @alchemy.run/cloudflare
```

## Core patterns

### One startup test per entry

Put `<entry>.startup.test.ts` next to the entry. `workerStarts` takes the URL of the entry, makes the bundle that Alchemy would deploy, starts it in workerd, and rejects with the error of the runtime when it does not start.

```ts
import { workerStarts } from "@r_masseater/kelvorin/startup";
import { expect, test } from "vite-plus/test";

const BUNDLING = { timeout: 120_000 };

test("the publisher starts bundled the way Alchemy deploys it", BUNDLING, () =>
  expect(workerStarts(new URL("./publisher.ts", import.meta.url))).resolves.toBeUndefined(),
);
```

### A Worker written as an Alchemy Effect

A file that exports a Worker made with `Cloudflare.Worker` and an Effect is bundled with an entry that Alchemy generates. Use `effectWorkerStarts` for it, with the same argument.

## Common mistakes

### HIGH: Importing the entry in the test instead

Node.js loads the source, not the bundle, and has no `cloudflare:workers`. Pass the URL to `workerStarts`.

### MEDIUM: Leaving the default test timeout

Bundling takes seconds. Give the test a timeout such as `120_000`.
