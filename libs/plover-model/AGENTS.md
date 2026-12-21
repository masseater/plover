# @r_masseater/plover-model

This private workspace holds the vocabulary of plover apps: queries, commands, access, data classes, routes, flags, limits and the app graph. `@r_masseater/plover` bundles it into its own dist, so apps never depend on it.

- The rules of `libs/plover/AGENTS.md` apply here too.
- This is the lowest layer of plover. It imports no other plover workspace except `@r_masseater/plover-theme`.
