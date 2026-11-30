# @masseater.dev/plover

This workspace is a full-stack framework for Effect UI apps that run on Cloudflare Workers.

- A query or command whose implementation must stay on the server is defined in a shared module, and its implementation is a `toLayer` call in a sibling `*.server.ts` file. The browser build never contains a `*.server.ts` module.
- The browser reaches every query and command at `<base>_api/<key>` (GET for queries, POST for commands) and every stream over Effect RPC at `<base>_rpc`. The Worker serves those routes and renders pages with Effect UI's `layerHttp`.
- Every feature and fix starts with a failing test. Behavior that has no test gets one before it changes.
- plover owns every Cloudflare pitfall an app could fall into: handle it by design, or fail the build or the start with a message that says the fix.
- Cloudflare Workers support is mandatory. Test every change by building `apps/plover-todo` and running it in Miniflare.
- The framework traces every app by itself in the Worker and the browser. A change that stops any of those signals is a regression, and `apps/plover-todo` checks them end to end.
- When you change how an app uses the framework, update the skill in `skills/`.
