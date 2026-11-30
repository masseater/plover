# @masseater.dev/d1-test

This workspace gives tests a real Cloudflare D1 database, with the app's migrations applied, and a real R2 bucket, both from Miniflare. Tests pass them to the code under test instead of mocking `cloudflare:workers`.

`makeD1` and `makeR2` register `beforeAll` and `afterAll` for the test file that imports them, so Miniflare starts and the migrations run once, before the first test, under a hook timeout of its own. Call them at module level of a test support file, never inside a test, and do not close the database from a test file. Tests only call `resetDatabase` or `resetBucket` between cases.
