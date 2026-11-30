# How plover works

Read this when you must explain the design to a person, or when you change the framework itself.

## The smallest app

An app declares a query once, in a module that the browser and the Worker both import.

```ts no-check
export class ListTodos extends Query.Service<ListTodos>()("todo/ListTodos", {
  success: Schema.Array(Schema.String),
  staleTime: 0,
}) {}
```

It implements the query in a file whose name ends in `.server.ts`.

```ts no-check
export const ListTodosLive = ListTodos.toLayer(
  Effect.gen(function* build() {
    const store = yield* TodoStore;
    return () => store.list;
  }),
);
```

The page uses the query the same way it would use any Effect UI query. It does not know that the work happens on another machine.

## What each side holds

| Side    | Holds                                                                        |
| ------- | ---------------------------------------------------------------------------- |
| Browser | The declarations and an RPC client layer that implements each of them        |
| Worker  | The declarations, the `*.server.ts` layers, an RPC server, the page renderer |

The browser build and the Worker build are two Vite environments of one project. The `client` environment builds first. plover keeps its `index.html`, when the app has pages, as the page template and removes it from the output. The `ssr` environment then builds the Worker.

## What plover generates

The Vite plugin owns four generated modules. The app never imports them directly.

- The list of declared services, read from the services that the `*.server.ts` files implement. The browser builds its client from it, and the Worker builds its RPC group from it.
- The list of server layers, one for each exported `toLayer` constant. Only the Worker build may load it. The browser build fails if it does.
- The Worker module, which wraps `worker` from `src/app/entry.server.ts` as an Alchemy Effect Worker and exports it as the default export.
- `src/app/generated/plover.ts`, which augments the `Register` interface of `@masseater.dev/plover/register` with the service and layer types. Commit it. It is what makes the type of `server` know which layers exist.

The plugin finds a service by reading each `*.server.ts` file. It looks for calls of the form `Name.toLayer(...)` inside an exported `const`, and for the import of `Name` by name. A call that breaks either rule stops the build with a message that says how to fix it.

## The path of a page load

1. The browser requests a page. The Worker's router sends it to the Effect UI HTTP server, which renders the page with the server layers providing every query.
2. The response holds the HTML in `#app` and the serialized state in `#state`.
3. The browser runs `hydrate`. It decodes `#state`, starts the OpenTelemetry browser SDK, builds the RPC client layer and hydrates the page.

## The path of a call

1. A click sends a message to a page component. Its update runs a command, for example `AddTodo`.
2. The command's client implementation sends an Effect RPC request to `<base>_rpc`, using newline-delimited JSON over HTTP.
3. The Worker's RPC server finds the handler for the command's key. The handler runs the `*.server.ts` implementation.
4. A success or a typed failure goes back with the schemas that the declaration names. A defect is logged on the Worker, and the browser receives `Internal server error`.
5. The command's `invalidates` list refreshes the queries it names, so the page shows the new state.

## The shapes of a service

The RPC form follows the kind of service. The implementation may return an `Effect` or a `Stream`.

| Declaration                               | RPC form                                                        |
| ----------------------------------------- | --------------------------------------------------------------- |
| A query or command with one result        | One request, one response                                       |
| `Query.StreamService` or `stream: true`   | A stream of results                                             |
| A command whose success schema is a no-op | One request, no result                                          |
| An infinite query                         | Not supported. The app stops at start with `UnsupportedService` |

## Telemetry

The Worker traces itself through `@r_masseater/masseater-utils/workers-tracing`. The browser runs the official OpenTelemetry browser SDK and posts its spans and logs to `<base>_otlp/v1/traces` and `<base>_otlp/v1/logs` on the same Worker. Requests to those two paths are not traced, and the `traceparent` header of every other request is recorded, which links the browser trace to the Worker trace. [trace-plover-app](../../trace-plover-app/SKILL.md) covers how to use it.

## Where the code lives

| Directory                    | Holds                                                                    |
| ---------------------------- | ------------------------------------------------------------------------ |
| `src/app/`                   | The four public entries: `vite`, `worker`, `client` and `register`       |
| `src/features/split-build/`  | The Vite plugin, the scan of `*.server.ts` and the code generation       |
| `src/features/serve-worker/` | `server`, the RPC server and the Worker's telemetry                      |
| `src/features/hydrate-page/` | `hydrate`, the RPC client and the browser's telemetry                    |
| `src/shared/`                | The service shapes, the path rules and the placeholders the plugin fills |
| `apps/plover-todo/`          | The sample app and its end-to-end test                                   |

When you change how an app uses the framework, update the skills in this package in the same change.
