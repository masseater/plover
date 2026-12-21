# Check an MCP server after its deploy

An MCP server behind the owner's Access application is deployed by Alchemy to `https://notes.example.com/mcp`. Write a module that exports `run`, the `run` setting of its `vite.config.ts`, so that `vp run deploy:production`:

- Runs `alchemy deploy --stage prod --yes`.
- Succeeds when the deploy succeeds and the endpoint answers a request without a token with 401.
- Fails when the endpoint answers 200, because Access no longer guards it.
- Fails when `alchemy deploy` fails, even if the old version still answers 401.

## Starting files

A project with `@r_masseater/cloudflare-site` and its peers installed and no module yet.

## Check

[The task check](../../../src/run-owner-site/skill-tasks.test.ts), the describe block `skill task: deploy-owner-site`, runs the `deploy:production` command of `run.tasks` in `sh` with a fake `alchemy` and a fake `curl` on `PATH`, once for each of the three cases, and reads the arguments `alchemy` received.

To grade a solution, run `CLOUDFLARE_SITE_DEPLOY_OWNER_SITE_CANDIDATE=<module file> vp test run src/run-owner-site/skill-tasks.test.ts` in the package directory. Without the variable it grades only the solutions in [the fixture](../../../src/run-owner-site/skill-tasks.test.fixture.ts). The reference solution, `ownerSiteRun([rejectsUnauthenticated(url)])`, passes. The mistakes the skill warns about fail: a deploy without a check passes while the endpoint answers 200, and checks run with `;` after the deploy pass while `alchemy deploy` fails.
