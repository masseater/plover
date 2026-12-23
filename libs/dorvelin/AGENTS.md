# @r_masseater/dorvelin

This workspace holds the unstyled parts for Effect UI apps: every part of `effect/ui/kit` with more features, parts the kit lacks, standalone behaviors, and the bridge that lets an AI agent read and operate all of them.

- Import only `effect` and `effect/ui/*` here. Plover depends on this package, never the reverse, and apps without Plover install it from npm.
- Compose kit parts through their public entry, `effect/ui/kit`. Its `internal/*` modules are not published.
- Keep state in the parent. A part emits a request event and draws the props it is given, for a person and for an agent alike.
- Describe every operable part with `describePart` and add a scene for it to `apps/dorvelin-gallery`, whose test drives every part by keyboard, axe and the agent in real Chrome.
