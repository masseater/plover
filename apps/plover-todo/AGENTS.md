# plover-todo

This workspace is the sample app of `@masseater.dev/plover`. It is not deployed. It exists to prove that the framework works on Cloudflare Workers.

- `src/app/todos.test.ts` builds the app, runs the Worker in Miniflare and drives it with Chrome. It checks that server code stays out of the browser bundle, that pages render and RPC calls work, and that the framework's automatic tracing reaches the Worker from both sides.
- Keep the app small. Add to it only what a plover change needs to be tested end to end.
