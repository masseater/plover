---
description: Catalogs plover build and runtime error messages alongside their fixes. Read when diagnosing an error printed by plover.
---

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
: A generated module was loaded before Vite resolved its config. This is a bug in plover or in the plugin order. Reproduce it with the plover-todo sample app and fix it in plover.

## Start of the Worker or the browser

`UnsupportedService` with `it is neither a Query nor a Command service`
: A `toLayer` call in a server file belongs to a service of another kind, such as a plain `Context.Service`. Implement only queries and commands in `*.server.ts` files.

`NoSuchElementError` from `hydrate`
: The document has no `#app` container or no `#state` element, so plover did not write it. plover writes both into every page it serves; look for a proxy, a cached page of another app or a file in `public/` that answers this address.

## Runtime

`Unexpected Node.js imports` with the `nodejs_compat` hint in the build log, or a Worker that fails to load in Miniflare
: The Worker needs the `nodejs_compat` compatibility flag. plover passes it to `vp dev` and to the prerender run. Cloudflare turns it on by the compatibility date and rejects it as a deployed flag, so do not add it to the stack. In your own Miniflare set `compatibilityFlags: ["nodejs_compat"]`.

`Internal server error` in the browser
: A server implementation died. Find `plover server implementation died` in the Worker's logs, which holds the cause, and follow it with <skill:@r_masseater/plover-skills#trace-plover-app>.

A call fails with a transport error in the browser
: The browser could not reach `<base>_api/<key>`, or `<base>_rpc` for a stream. Request the URL with curl and read the status: 400 means the arguments do not fit the schema, and 404 means the base or the key does not match. A transport error surfaces as a defect, not as a typed failure.
