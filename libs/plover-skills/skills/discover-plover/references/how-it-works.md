---
description: Explains how plover's query declarations, server layers, and build pipeline work internally. Read when explaining the design or changing the framework.
---

# How plover works

Read this when you must explain the design to a person, or when you change the framework itself.

## The smallest app

An app declares a query once, in a module that the browser and the Worker both import.

```ts no-check
export class ListTodos extends queryService<ListTodos>()({
  access: ownerAccess(),
  success: Schema.Array(Schema.String),
  maxItems: 200,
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
| Browser | The declarations and an HTTP client layer that implements each of them       |
| Worker  | The declarations, the `*.server.ts` layers, the derived routes, the renderer |

The browser build and the Worker build are two Vite environments of one project. The `client` environment builds first. When the app has `src/app.ts`, plover generates the client entry and the page template from the client build manifest. Nothing in `dist/client/` is an HTML file. The `ssr` environment then builds the Worker. After both builds, plover starts the Worker in a Vite preview server, renders every path in `prerender` into `dist/client/`, writes `_headers` with the page security headers that the Worker sends, including the sources the app declares in `csp`, and checks the output against the Cloudflare limits.

## What plover generates

The Vite plugin owns four generated modules. The app never imports them directly.

- The list of declared services, read from the services that the `*.server.ts` files implement. The browser builds its client from it, and the Worker builds its routes from it.
- The list of server layers, one for each exported `toLayer` constant. Only the Worker build may load it. The browser build fails if it does.
- The Worker module, which wraps `worker` from `src/entry.server.ts` as an Alchemy Effect Worker and exports it as the default export.
- `src/generated/plover.ts`, which augments the `Register` interface of `@r_masseater/plover/register` with the service and layer types. Commit it. It is what makes the type of `server` know which layers exist.

The plugin finds a service by reading each `*.server.ts` file. It looks for calls of the form `Name.toLayer(...)` inside an exported `const`, and for the import of `Name` by name. A call that breaks either rule stops the build with a message that says how to fix it.

## The path of a page load

1. The browser requests a page. The Worker's router sends it to the Effect UI HTTP server, which renders the page with the server layers providing every query.
2. The response holds the HTML in `#app` and the serialized state in `#state`. A query that has not ended within 100 ms is sent as its loading state, and its answer follows at the end of the same response, for up to 10 seconds. The status is the one of the first part, so a query that fails after it does not change the status.
3. The generated client entry runs `start(app)`. It decodes `#state`, starts the OpenTelemetry browser SDK, builds the HTTP client layer and hydrates the page.

A page listed in `prerender` skips step 1: Cloudflare serves the HTML file from the static assets, and step 3 runs the same way.

## The path of a call

1. A click sends a message to a page component. Its update runs a command, for example `AddTodo`.
2. The command's client implementation sends `POST <base>_api/AddTodo` with the arguments as JSON. A query sends `GET` with the arguments in `?args=`, or `POST` with them in the body when the URL would pass 8 KiB.
3. The Worker's route for that key checks the declaration's `access` against the caller, answering 401 or 403 when it refuses, decodes the arguments and runs the `*.server.ts` implementation inside a span named after the key.
4. A success goes back as 200 with JSON, and a typed failure as a 422 problem whose `failure` is encoded with the schemas that the declaration names. A defect is logged on the Worker, and the browser receives 500 with `Internal server error`.
5. The command's `invalidates` list refreshes the queries it names, so the page shows the new state. For the targets whose arguments are known, the browser asks for them in the command's own request, and the Worker runs them after the command and returns them with its result, so the refresh costs no second request.

## The shapes of a service

The HTTP form follows the kind of service. The implementation may return an `Effect` or a `Stream`.

| Declaration                               | HTTP form                                               |
| ----------------------------------------- | ------------------------------------------------------- |
| A query with one result                   | `GET <base>_api/<key>?args=`, with an ETag              |
| An infinite query                         | `GET <base>_api/<key>?args=&cursor=`, one page per call |
| A command with one result                 | `POST <base>_api/<key>`, 200 with the result            |
| A command whose success schema is a no-op | `POST <base>_api/<key>`, 204                            |
| `streamQueryService` or `stream: true`    | Effect RPC at `<base>_rpc`, a stream of results         |

## Telemetry

The Worker traces itself through `@r_masseater/workers-otel/workers-tracing`. The browser runs the official OpenTelemetry browser SDK and posts its spans, logs and metrics to `<base>_otlp/v1/traces`, `<base>_otlp/v1/logs` and `<base>_otlp/v1/metrics` on the same Worker. Requests to those three paths are not traced, and the `traceparent` header of every other request is recorded, which links the browser trace to the Worker trace. <skill:@r_masseater/plover-skills#trace-plover-app> covers how to use it.

## Where the code lives

| Directory                                       | Holds                                                                                                                                           |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `libs/plover/src/`                              | The public entries, the Vite plugin and the build: reading sources, code generation, prerender, the checks of the output, and the Alchemy stack |
| `libs/plover-model/src/`                        | The service shapes, access rules, limits, messages and flags that the build, the Worker and the browser share                                   |
| `libs/plover-worker/src/`                       | The Worker: the derived routes, the guard of commands, sign-in, D1, security headers and telemetry                                              |
| `libs/plover-render/src/`                       | The browser: `hydrate`, the HTTP client, telemetry, and the source maps of both sides                                                           |
| `libs/plover-ui/src/`, `libs/plover-theme/src/` | The parts of the pages, and the theme they are drawn in                                                                                         |
| `libs/plover-act/src/`                          | The acts and the studio they are recorded in                                                                                                    |
| `apps/plover-todo/`                             | The sample app and its end-to-end tests                                                                                                         |

When you change how an app uses the framework, update the skills in this package in the same change.
