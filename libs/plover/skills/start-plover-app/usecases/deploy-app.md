---
description: Read when writing the Alchemy stack that deploys and traces a plover app.
---

# Deploy an app

The Worker is deployed by an Alchemy stack inside the app. Create it with `website` from `@r_masseater/plover/stack`, which sets the compatibility date, `notFoundHandling` and Workers Traces, and trace the stack.

```ts no-check
import { SecretsStore, providers, state } from "@alchemy.run/cloudflare";
import { PloverProbeSecret, clientSourceMapsProvider, website } from "@r_masseater/plover/stack";
import { withWorkersTracing } from "@r_masseater/workers-otel/workers-tracing/alchemy";
import { Stack } from "alchemy";
import { Effect, Layer } from "effect";

const ploverProviders = Layer.mergeAll(
  clientSourceMapsProvider,
  Layer.succeed(
    PloverProbeSecret,
    Effect.succeed(SecretsStore.Secret.lookup({ storeId: "<store id>", name: "<secret name>" })),
  ),
);

const web = website("Web", { limits: { cpuMs: 100 } });

export default Stack(
  "<name>",
  {
    providers: Layer.provideMerge(ploverProviders, withWorkersTracing()(providers())),
    state: state(),
  },
  Effect.gen(function* stack() {
    const { url } = yield* web;
    return { url };
  }),
);
```

`PloverProbeSecret` is a random value in the Cloudflare Secrets Store that opens plover's own check routes on the deployed Worker, and `clientSourceMapsProvider` uploads the source maps of the browser code to R2. `website` does not type-check without both. The stack imports `@r_masseater/workers-otel`, so add it to the app at the version that plover depends on.

Alchemy appends its own Cloudflare plugin to the plugins of `vite.config.ts` and runs the build. plover detects that and does not add a second copy.

Without `withWorkersTracing`, the Worker's traces and logs are not kept. After the deploy, check that spans arrive, as the tracing skill describes.

Alchemy turns on `nodejs_compat` for every Worker by default. Check the cost of domains, bindings and usage limits before the first deploy.
