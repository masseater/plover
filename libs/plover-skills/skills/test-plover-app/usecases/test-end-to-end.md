---
description: Read when testing a plover app end to end.
---

# Test an app end to end

Copy the structure of the sample app's test and support module.

## Add the dev dependencies

The app needs `miniflare`, `playwright-core`, `@r_masseater/workers-otel/vitest-otlp` and `@effect/platform-node`. Declare in the app's `vite.config.ts` why each is needed, as the sample does under `msch.devDependencies`.

The config lists both plugins, `plover()` and the `otlp()` of `@r_masseater/workers-otel/vitest-otlp`. The test builds the app itself, with the app's own config in production mode.

## Write the steps

Build the app. Call `createBuilder({ root, mode: "production" })` from `vite-plus`, then `buildApp()`. This writes `dist/client` and `dist/ssr/index.js`.

Check the split. Read every script in `dist/client/assets` and read `dist/ssr/index.js`. A string that only the server code holds, such as the key of a server-only service, must be in the Worker and absent from the browser scripts.

Run the Worker. Read every script under `dist/ssr` into `modules`, a record of its path there to `{ type: "esm", contents }`. Start Miniflare with `workers: [{ config: { name: "app", compatibilityDate, compatibilityFlags: ["nodejs_compat"], manifest: { mainModule: "index.js", modules }, assets: { directory: "dist/client", hasUserWorker: true } } }]`.

Fetch a page and a missing path. The page must contain the rendered HTML, and the unknown path must answer 404.

Drive the browser. Launch Chrome through `playwright-core`, open the Miniflare URL, wait for `networkidle`, click a button that runs a command, and wait for the result.

Assert the traces. Start Miniflare with a streaming tail from `tailWorker({ serviceName })` of `@r_masseater/workers-otel/vitest-otlp/workers`. Click, then hide the page as `HIDDEN` in the sample app's test does, by setting `visibilityState` to `hidden` and dispatching `visibilitychange`. Wait for spans and logs with `waitForSpans` and `waitForLogs`, then assert them as the list in the tracing skill does.

## Run it

```sh
vp test run
```

Run it from the app's directory. The test passes only when every point in "What the test proves" holds.
