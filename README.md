# Plover

![Plover logo](.github/logo.svg)

Plover builds full-stack apps on [Cloudflare Workers](https://developers.cloudflare.com/workers/) from [Effect](https://effect.website) UI: a query or a command is declared in a module the browser can import, implemented in a `.server.ts` file, and called from the browser as a REST-style URL. The build prerenders the pages and fails when the output breaks a Cloudflare limit, an accessibility rule or a security rule.

It is for people who write Effect UI apps and want the Worker, the browser entry and the HTML page generated from file conventions, with the app deployed as an [Alchemy](https://alchemy.run) stack.

Plover is based in spirit on [Void](https://void.cloud), the full-stack framework for Cloudflare Workers from [VoidZero](https://voidzero.dev), and adds many features of its own on top of that idea. It depends deeply on Effect: pages, queries, commands, server code and the deploy stack are all written with it, so an app that does not use Effect cannot use Plover.

> Plover is a personal project of [masseater](https://github.com/masseater). It is not made, endorsed or supported by VoidZero, and has no relation to the official Void or [Vite+](https://viteplus.dev) projects.

## What you write

A declaration says what a query takes and gives, and who may call it. The browser imports this file.

```ts no-check
import { ownerAccess, queryService } from "@r_masseater/plover";
import { Schema } from "effect";

export class ListTodos extends queryService<ListTodos>()({
  access: ownerAccess(),
  success: Schema.Array(Schema.String),
  maxItems: 200,
  staleTime: 0,
}) {}
```

The implementation lives in a `.server.ts` file that the browser never receives, and it is an ordinary Effect layer.

```ts no-check
import { Effect } from "effect";

export const ListTodosLive = ListTodos.toLayer(
  Effect.gen(function* build() {
    const store = yield* TodoStore;
    return () => store.list;
  }),
);
```

Pages are Effect UI components that name the queries they show. Plover writes the browser entry, the HTML page and the Worker from `src/app.ts`, `src/entry.server.ts` and the `*.server.ts` files, so an app has no `index.html` and no client entry. The sample app in this repository shows every file.

## Quick start

You need Node.js 26.13.1 or newer, [Vite+](https://viteplus.dev) and a Cloudflare account to deploy.

```sh
vp add @r_masseater/plover effect alchemy @alchemy.run/cloudflare @effect/platform-node
```

Add the plugin to `vite.config.ts`.

```ts
import { plover } from "@r_masseater/plover/vite";
import { defineConfig } from "vite-plus";

import { theme } from "./src/theme.ts";

export default defineConfig({
  plugins: [
    plover({
      name: "my-app",
      theme,
      visibility: "owner",
      optOut: { login: "Cloudflare Access guards it" },
    }),
  ],
});
```

`vp dev` runs the app in workerd, the runtime of Workers, and `vp build` writes the Worker and the static assets that the Alchemy stack deploys.

A coding agent can do the setup: the package ships the skill `start-plover-app`, which takes an app from an empty directory to a built Worker, and the other skills of this repository cover server code, the Cloudflare stack, tests and the rest.

## Packages

Each package has its own README on npm.

- [@r_masseater/plover](https://www.npmjs.com/package/@r_masseater/plover) is the framework.
- [@r_masseater/dorvelin](https://www.npmjs.com/package/@r_masseater/dorvelin) adds controls, features and AI operation to the Effect UI kit, for apps with or without Plover.
- [@r_masseater/tarnivel](https://www.npmjs.com/package/@r_masseater/tarnivel) connects Effect code to a [D1](https://developers.cloudflare.com/d1/) database through Drizzle, with atomic writes and `LIKE` searches that match a term literally.
- [@r_masseater/kelvorin](https://www.npmjs.com/package/@r_masseater/kelvorin) gives Vitest tests a real D1 database and [R2](https://developers.cloudflare.com/r2/) bucket from [Miniflare](https://developers.cloudflare.com/workers/testing/miniflare/), and checks that a bundled Worker starts.
- [@r_masseater/workers-otel](https://www.npmjs.com/package/@r_masseater/workers-otel) puts the spans and logs of Effect code into Workers traces, and receives and asserts [OpenTelemetry](https://opentelemetry.io) data in Vitest tests.
- [@r_masseater/workers-tracing](https://www.npmjs.com/package/@r_masseater/workers-tracing) checks after a deploy that the spans a Worker should record reached Cloudflare.
- [@r_masseater/og-card](https://www.npmjs.com/package/@r_masseater/og-card) draws the link preview image of a site at build time.
- [@r_masseater/cloudflare-site](https://www.npmjs.com/package/@r_masseater/cloudflare-site) holds the Alchemy stack parts and the deploy task that masseater's apps use to deploy to Cloudflare. It is made for masseater's account and zone.

The repository also holds the sample app that runs Plover end to end, a browser demo of [@r_masseater/injection-bisect](https://www.npmjs.com/package/@r_masseater/injection-bisect) that runs at [masseater.dev/injection-bisect](https://masseater.dev/injection-bisect/), a gallery that draws every part of `@r_masseater/dorvelin`, a tool that reads the run logs of Workers, and one that opens the deployed apps in real browsers to check that their errors reach those logs.

## Development

Every check of this repository runs through one command: `vp run verify`. `vp run ci` runs it with every test. Versions are raised by the release pull request that opens on each push to main, and merging it publishes the packages to npm.

## License

[AGPL-3.0](LICENSE) for the repository. Each package states its own license in its own directory.
