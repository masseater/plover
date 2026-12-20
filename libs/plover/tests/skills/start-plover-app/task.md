# Create the smallest plover app

An empty directory holds only a `package.json` with the app's name. Write the files of a plover app with one page, so that `vp build` builds it into a Worker and writes `src/generated/plover.ts`.

- The home page at `/` shows one heading.
- The 404 page at any other address shows its own heading.
- The app is private, so it needs no OGP image or sitemap.

## Starting files

A Vite+ project with `@r_masseater/plover`, `effect` and `vite-plus` installed and no source files yet.

## Check

[The task check](../../../src/skill-tasks.test.ts), the describe block `skill task: start-plover-app`, writes the files into a directory next to the package, links `@r_masseater/plover` into it and runs the Vite build in production mode. The build must succeed, `dist/ssr/index.js` must exist and `src/generated/plover.ts` must be written.

To grade a solution, run `PLOVER_START_PLOVER_APP_CANDIDATE=<app directory> vp test run src/skill-tasks.test.ts` in the package directory. Without the variable it grades only the solutions in [the fixture](../../../src/skill-tasks.test.fixture.ts). The reference solution, which follows the use case that creates an app, passes. The mistakes the skill warns about fail: an app without `src/icon.svg` fails with the message that names the file, and an app that exports `App` instead of `app` fails because the generated entry imports `app` by name.
