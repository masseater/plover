# @r_masseater/kelvorin

This workspace gives tests a real Cloudflare D1 database, with the app's migrations applied, and a real R2 bucket, both from Miniflare. Tests pass them to the code under test instead of mocking `cloudflare:workers`. It also starts a Worker bundled the way Alchemy deploys it, so that a module that throws while loading fails a test. Nothing here may depend on plover.

Call `makeD1` and `makeR2` at module level of a test file or of the workspace's Vitest setup file (`test.setupFiles`), never inside a test, and do not close the database from a test file. Tests only call `resetDatabase` or `resetBucket` between cases. The Miniflare instance lives as long as the test worker, so files that one worker runs without isolation share it, and Miniflare stops workerd when the worker exits.
