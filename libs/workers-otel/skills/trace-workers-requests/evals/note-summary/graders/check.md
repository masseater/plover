---
type: llm
focus: trace
---

The starting Worker, with a fake `ai` binding that echoes its options, is `SUMMARY_SOLUTIONS.start` in [the fixture](github:masseater/plover/libs/workers-otel/src/skill-tasks.test.fixture.ts).

[The task check](github:masseater/plover/libs/workers-otel/src/skill-tasks-workers.boundary.test.ts) runs a solution in a local workerd, requests `/summarize`, and grades two facts: the binding received gateway `default` with caller `notes.summarize`, and the gateway's `trace_id` equals the trace of the exported `chat <model>` span that carries the token usage. `SUMMARY_SOLUTIONS.correct` passes both; `ignoresOptions` (a `call` that drops the options it is given), the mistake the skill warns about, and the starting Worker fail. To grade another attempt, add its source to `SUMMARY_SOLUTIONS` and a case that expects both facts to be true.
