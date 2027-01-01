# @r_masseater/kelvorin

This workspace gives tests a real Cloudflare D1 database, with the app's migrations applied, and a real R2 bucket, both in workerd through `@alchemy.run/cloudflare-runtime`. Tests pass them to the code under test instead of mocking `cloudflare:workers`. It also starts a Worker bundled the way Alchemy deploys it, so that a module that throws while loading fails a test. Nothing here may depend on plover.

Call `makeD1` and `makeR2` at module level of a test file or of the workspace's Vitest setup file (`test.setupFiles`), never inside a test or in a module that several test files import, and do not close the database from a test file. Tests only call `resetDatabase` or `resetBucket` between cases. The database closes after the last test of the file that made it; one made inside a test is never closed and leaves workerd running.

`openedDatabase` sends `batch` through a Durable Object, because `PlatformProxy` of `@alchemy.run/cloudflare-runtime` 2.0.0-beta.88 loses the statements in the list (fixed after it by [alchemy#4182](https://github.com/alchemy-run/alchemy/pull/4182)). Return the database of `PlatformProxy` as it is once a version with the fix is out.
