# Deploy an app

The Worker is deployed by an Alchemy stack inside the app. Use one Vite website resource and trace it.

```ts no-check
import { Website, providers, state } from "@alchemy.run/cloudflare";
import { withWorkersTracing } from "@r_masseater/masseater-utils/workers-tracing/alchemy";
import { Stack } from "alchemy";
import { Effect } from "effect";

const web = Website.Vite("Web");

export default Stack(
  "<name>",
  { providers: withWorkersTracing()(providers()), state: state() },
  Effect.gen(function* stack() {
    const { url } = yield* web;
    return { url };
  }),
);
```

Alchemy appends its own Cloudflare plugin to the plugins of `vite.config.ts` and runs the build. plover detects that and does not add a second copy.

Without `withWorkersTracing`, the Worker's traces and logs are not kept. After the deploy, check that spans arrive, as the tracing skill describes.

Alchemy turns on `nodejs_compat` for every Worker by default. Check the cost of domains, bindings and usage limits before the first deploy.
