# Plover

Follow `mstyle`, a skill in the `mstyle` plugin of [masseater/agent-plugins](github:masseater/agent-plugins) that says which skills to load in each situation. The project settings of Claude Code enable that plugin and `mstyle-principles`, and `vp install` puts the other skills in `.agents/skills/`.

Each workspace has its own AGENTS.md describing it and the rules that apply only there. Read it before changing that workspace.

This repository holds Plover, a full-stack framework for Effect UI apps on Cloudflare Workers, the sample app that runs it end to end, a browser demo of `@r_masseater/injection-bisect` that is deployed to production, the Effect UI controls of `@r_masseater/dorvelin` with their gallery, the OpenTelemetry library for Workers and their tests, and the test and log tools around it. The packages that other repositories use are published to npm under `@r_masseater/*`.

## Tech stack

The base stack is TypeScript 7, Effect, Alchemy, Cloudflare and Vite+.

## Commands

- `vp run verify` runs every check in this repository except the tests. The pre-push hook and the stop hook run it.
- `vp run ci` runs verify and every test. The `verify` workflow runs it on each push to main; tests do not run before a push.
- To run one test, run `vp test run <file>` in that package's directory.
- After a change, run `vp test run --since-last-run` at the repository root to run only the tests the change affects.
- Dispatching the `task` workflow on main runs one task, such as `probe-production` or `worker-logs`, in every workspace that defines it, with the Cloudflare credentials of this repository.
- Leave versions alone in a pull request. On each push to main, the `release` workflow runs `msch publish dispatch`, which starts the `publish` workflow for every workspace whose version is not out yet, and `msch publish propose`, which opens or updates the release pull request that raises the versions of the workspaces changed since their last release.

## Rules

- Build every check of the repository into msch. Do not create checks anywhere else.
- Do not write the owner's email address in this repository.
