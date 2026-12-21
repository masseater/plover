# @r_masseater/plover-ui

This private workspace holds the parts, the design system and the browser-side behaviors that plover pages are drawn with. `@r_masseater/plover` bundles it into its own dist, so apps never depend on it.

- The rules of `libs/plover/AGENTS.md` apply here too.
- Its package.json never lists a plover workspace that depends on it, so the plover workspaces stay free of cycles.
