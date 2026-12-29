---
type: llm
focus: trace
---

[The task check](github:masseater/plover/libs/kelvorin/src/start-worker/startup-task.test.ts), the tests whose names start with `skill task: check-worker-startup`, calls `startup` with a Worker that imports `cloudflare:workers` and answers, and with one that throws while loading.

To grade a solution, run `KELVORIN_CHECK_WORKER_STARTUP_CANDIDATE=<module file> vp test run src/start-worker/startup-task.test.ts` in the package directory. Without the variable it grades only the solutions in the test. The reference solution, `workerStarts`, passes. The mistake the skill warns about fails: importing the entry in Node.js rejects the Worker that starts.
