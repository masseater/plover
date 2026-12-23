# Prove that a Worker starts

A Worker is deployed by Alchemy from its `main` file. Write a module that exports `startup(main)`, which takes the URL of such a file and returns a Promise, so that:

- The Promise resolves for a Worker that starts, including one that imports `cloudflare:workers`.
- The Promise rejects with the error of the runtime for a Worker that builds but throws while it loads.

## Starting files

A project with `@r_masseater/kelvorin`, `@alchemy.run/cloudflare` and `miniflare` installed. The check supplies the Workers.

## Check

[The task check](../../../src/start-worker/startup-task.test.ts), the tests whose names start with `skill task: check-worker-startup`, calls `startup` with a Worker that imports `cloudflare:workers` and answers, and with one that throws while loading.

To grade a solution, run `KELVORIN_CHECK_WORKER_STARTUP_CANDIDATE=<module file> vp test run src/start-worker/startup-task.test.ts` in the package directory. Without the variable it grades only the solutions in the test. The reference solution, `workerStarts`, passes. The mistake the skill warns about fails: importing the entry in Node.js rejects the Worker that starts.
