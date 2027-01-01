# @r_masseater/plover

plover builds full-stack apps on Cloudflare Workers from Effect UI: the server side of each query and command is a `.server.ts` file, the browser calls it as a REST-style URL, and the build prerenders pages and fails when the output breaks a Cloudflare limit, an accessibility rule or a security rule. It is for people who write Effect UI apps and want the Worker, the browser entry and the HTML page generated from file conventions.

plover is based in spirit on [Void](https://void.cloud), the full-stack framework for Cloudflare Workers from [VoidZero](https://voidzero.dev), and adds many features of its own on top of that idea. It depends deeply on [Effect](https://effect.website): pages, queries, commands, server code and the deploy stack are all written with it, so an app that does not use Effect cannot use plover.

> plover is a personal project of [masseater](https://github.com/masseater). It is not made, endorsed or supported by VoidZero, and has no relation to the official Void or [Vite+](https://viteplus.dev) projects.

```sh
vp add @r_masseater/plover effect alchemy @alchemy.run/cloudflare @effect/platform-node
```

Add `@r_masseater/tarnivel`, `@effect/sql-d1` and `drizzle-orm` when the app stores data in D1, and `@r_masseater/kelvorin`, `miniflare` and `playwright-core` for the tests of the testing skill.

## Core Concepts

- **Server file**: a `.server.ts` file that holds the server side of one query or command, called as a URL.
- **File convention**: the Worker, browser entry and HTML page are generated from where files sit.
- **Build check**: the build fails when the output breaks a Cloudflare limit, an accessibility rule or a security rule.

## Usage

You need Node.js 26.13.1 or newer, Vite+ and a Cloudflare account to deploy. Add the plugin to `vite.config.ts`; the app then writes no `index.html` and no browser entry.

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

```sh
vp dev
vp build
```

`vp dev` runs the app in workerd, and `vp build` writes the Worker and the static assets that the Alchemy stack deploys.

## Agent skills

The package ships the agent skill `start-plover-app`, which takes an app from an empty directory to a built Worker. Add `permissions: { "@r_masseater/plover": { skills: true } }` to `pnpm-workspace.yaml` and `vp install` links it into the skill directories of your agents. The skills for the rest of the work, such as server code, the Cloudflare stack and tests, live in the `libs/plover-skills` folder of this repository; install them at a pinned commit with the `skills` setting of [`@r_masseater/vpa-skills`](https://www.npmjs.com/package/@r_masseater/vpa-skills).

## License

[MIT](LICENSE)
