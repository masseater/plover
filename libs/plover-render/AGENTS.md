# @r_masseater/plover-render

This private workspace renders plover pages on the server, hydrates them in the browser and records their telemetry and source maps. `@r_masseater/plover` bundles it into its own dist, so apps never depend on it.

- The rules of `libs/plover/AGENTS.md` apply here too.
- Its package.json never lists a plover workspace that depends on it, so the plover workspaces stay free of cycles.
