# @masseater.dev/plover

This workspace is a full-stack framework for Effect UI apps that run on Cloudflare Workers.

- A query or command whose implementation must stay on the server is defined in a shared module, and its implementation is a `toLayer` call in a sibling `*.server.ts` file. The browser build never contains a `*.server.ts` module.
- The browser reaches every query and command at `<base>_api/<key>` (GET for queries, POST for commands) and every stream over Effect RPC at `<base>_rpc`. The Worker serves those routes and renders pages with Effect UI's `layerHttp`.
- Every feature and fix starts with a failing test. Behavior that has no test gets one before it changes.
- plover owns every Cloudflare pitfall an app could fall into: handle it by design, or fail the build or the start with a message that says the fix.
- Cloudflare Workers support is mandatory. Test every change by building `apps/plover-todo` and running it in Miniflare.
- The framework traces every app by itself in the Worker and the browser. A change that stops any of those signals is a regression, and `apps/plover-todo` checks them end to end.
- When you change how an app uses the framework, update the skill in `skills/`.
- The value of a framework today is that apps get a good experience without asking for it. Whatever every app would end up building to meet ordinary requirements belongs in plover as a default behavior, not in the app and not in a skill. Prefetching the data of the page a link leads to, loading the next page of an infinite list, and optimistic updates of the data a command changes all happen without the app calling anything for them; an app only opts out.
- Names are derived, never written by hand. A query's or command's key comes from its class name, so the app does not repeat it as a string.
- The bundled skills in `skills/` cover only the API plover itself adds. How to use Effect, Effect UI, Alchemy or Cloudflare as they are is not a plover skill. When a procedure is frequent enough to need a skill, make it a feature of plover instead and delete the skill.
- Apps run on Effect UI and plover only, with no React runtime. Shared Effect UI parts live in `libs/ui`.
- plover must do everything TanStack Start, Elysia and TanStack Query did for the apps: prerendering to static assets, REST URLs and infinite queries. Static sites are plover apps too.
- A breaking API change is fine. Change every app in the same flow and write the migration procedure as a skill.
- Measure performance before and after every change that could move it.
