---
type: llm
focus: trace
---

[The task check](github:masseater/plover/libs/cloudflare-site/src/run-owner-site/skill-tasks.test.ts), the describe block `skill task: deploy-owner-site`, runs the `deploy:production` command of `run.tasks` in `sh` with a fake `alchemy` and a fake `curl` on `PATH`, once for each of the three cases, and reads the arguments `alchemy` received.

To grade a solution, run `CLOUDFLARE_SITE_DEPLOY_OWNER_SITE_CANDIDATE=<module file> vp test run src/run-owner-site/skill-tasks.test.ts` in the package directory. Without the variable it grades only the solutions in [the fixture](github:masseater/plover/libs/cloudflare-site/src/run-owner-site/skill-tasks.test.fixture.ts). The reference solution, `ownerSiteRun([rejectsUnauthenticated(url)])`, passes. The mistakes the skill warns about fail: a deploy without a check passes while the endpoint answers 200, and checks run with `;` after the deploy pass while `alchemy deploy` fails.
