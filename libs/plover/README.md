# @r_masseater/plover

plover builds full-stack apps on Cloudflare Workers from Effect UI: the server side of each query and command is a `.server.ts` file, the browser calls it as a REST-style URL, and the build prerenders pages and fails when the output breaks a Cloudflare limit, an accessibility rule or a security rule. It is for people who write Effect UI apps and want the Worker, the browser entry and the HTML page generated from file conventions.

```sh
vp add @r_masseater/plover effect alchemy @alchemy.run/cloudflare @alchemy.run/cloudflare-runtime @distilled.cloud/cloudflare @effect/platform-node
vp add @capsizecss/core @capsizecss/metrics @effect/opentelemetry @effect/platform-node-shared @jridgewell/trace-mapping @paper-design/shaders @resvg/resvg-js @rolldown/pluginutils @sentry/browser axe-core better-auth @better-auth/passkey fontaine happy-dom jose lightningcss lucide oxfmt parse5
vp add @opentelemetry/api @opentelemetry/browser-instrumentation @opentelemetry/browser-sdk @opentelemetry/core @opentelemetry/exporter-logs-otlp-http @opentelemetry/exporter-trace-otlp-http @opentelemetry/otlp-transformer @opentelemetry/sdk-logs @opentelemetry/sdk-trace
vp add @r_masseater/node-repo @r_masseater/quinvaro @r_masseater/workers-otel
```

plover takes these as optional peers so that an entry you do not use never forces its packages on you, and an app needs all of the packages above. Install the three `@r_masseater/*` packages at the exact versions that `peerDependencies` of plover lists. Install `drizzle-orm` and `@effect/sql-d1` as well when the app stores data in D1, and `miniflare` and `playwright-core` for the tests of the testing skill.

## Usage

You need Node.js 26.13.1 or newer, Vite+ and a Cloudflare account to deploy. Add the plugin to `vite.config.ts`; the app then writes no `index.html` and no browser entry.

```ts
import { plover } from "@r_masseater/plover/vite";
import { defineConfig } from "vite-plus";

export default defineConfig({ plugins: [plover()] });
```

```sh
vp dev
vp build
```

`vp dev` runs the app in workerd, and `vp build` writes the Worker and the static assets that the Alchemy stack deploys.

## Agent skills

The package ships the agent skill `start-plover-app`, which takes an app from an empty directory to a built Worker. Add `permissions: { "@r_masseater/plover": { skills: true } }` to `pnpm-workspace.yaml` and `vp install` links it into the skill directories of your agents. The skills for the rest of the work, such as server code, the Cloudflare stack and tests, live in the `libs/plover-skills` folder of this repository; install them at a pinned commit with the `skills` setting of `@r_masseater/vite-plus-adopt`.

## License

[MIT](LICENSE)
