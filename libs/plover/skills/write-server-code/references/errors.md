# Errors and their fixes

Each message below is printed by plover itself. Find yours and apply the fix.

## Build

`<file> is a server module and cannot be part of the browser build.`
: Browser code imports a `*.server.ts` file or the generated list of server layers. Import the declaration module instead.

`<Name>.toLayer implements a service that is not imported by name. Define <Name> in a module the browser can import, and import it here.`
: The `.server.ts` file reaches the service through a namespace import, a local definition or a re-export it cannot follow. Declare the service in a shared module and import it as `import { Name } from ...`.

`<Name>.toLayer is not part of an exported const. Export the layer, as in export const <Name>Live = <Name>.toLayer(...).`
: The `toLayer` call is not inside an `export const`. Move it into one.

A syntax error of a `*.server.ts` file
: plover parses each server file with the Vite parser and prints its messages with the file name. Fix the syntax.

`plover needs the ssr environment.`
: The Vite config changed or removed the `ssr` environment. Remove that change.

`plover needs Vite's client environment.`
: The Vite config removed the `client` environment. Restore it.

`plover needs an absolute Vite base, not <base>.`
: Set `base` to a path that starts with `/`, such as `/` or `/app/`.

`plover ran before Vite resolved its config.`
: A generated module was loaded before Vite resolved its config. This is a bug in plover or in the plugin order. Reproduce it with `apps/plover-todo` and fix it in plover.

## Start of the Worker or the browser

`UnsupportedService` with `an infinite query has no RPC form yet`
: A registered service is an infinite query. Replace it with a plain query that takes a page argument.

`UnsupportedService` with `it is neither a Query nor a Command service`
: A `toLayer` call in a server file belongs to a service of another kind, such as a plain `Context.Service`. Implement only queries and commands in `*.server.ts` files.

`NoSuchElementError` from `hydrate`
: `index.html` has no `#app` container, or the server page has no `#state` element. Check the template against [start-plover-app](../../start-plover-app/SKILL.md).

## Runtime

`Failed to load url node:async_hooks` in the dev server, or `Unexpected Node.js imports` with the `nodejs_compat` hint in the build log
: The Worker needs the `nodejs_compat` compatibility flag. A Worker deployed through Alchemy has it by default. In Miniflare set `compatibilityFlags: ["nodejs_compat"]`. The plain `vp dev` of an app does not set it yet.

`Internal server error` in the browser
: A server implementation died. Find `plover server implementation died` in the Worker's logs, which holds the cause, and follow it with [trace-plover-app](../../trace-plover-app/SKILL.md).

A call fails with a transport error in the browser
: The browser could not reach `<base>_rpc`. Check that the Worker serves that path and that the base matches. A transport error surfaces as a defect, not as a typed failure.
