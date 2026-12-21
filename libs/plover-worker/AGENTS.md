# @r_masseater/plover-worker

This private workspace is the Worker side of plover apps: routing, REST, sign-in, security headers, D1, and the remote and implementation slots that the build fills with the app's code. `@r_masseater/plover` bundles it into its own dist, so apps never depend on it.

- The rules of `libs/plover/AGENTS.md` apply here too.
- Import the two slots only through the `#/remotes` and `#/implementations` specifiers that the `imports` field of `package.json` maps. The build of `@r_masseater/plover` keeps those specifiers out of the bundle and replaces them with the app's code.
