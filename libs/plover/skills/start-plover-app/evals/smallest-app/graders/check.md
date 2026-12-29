---
type: llm
focus: trace
---

[The task check](github:masseater/plover/libs/plover/src/skill-tasks.test.ts), the describe block `skill task: start-plover-app`, writes the files into a directory next to the package, links `@r_masseater/plover` into it and runs the Vite build in production mode. The build must succeed, `dist/ssr/index.js` must exist and `src/generated/plover.ts` must be written.

To grade a solution, run `PLOVER_START_PLOVER_APP_CANDIDATE=<app directory> vp test run src/skill-tasks.test.ts` in the package directory. Without the variable it grades only the solutions in [the fixture](github:masseater/plover/libs/plover/src/skill-tasks.test.fixture.ts). The reference solution, which follows the use case that creates an app, passes. The mistakes the skill warns about fail: an app without `src/icon.svg` fails with the message that names the file, and an app that exports `App` instead of `app` fails because the generated entry imports `app` by name.
