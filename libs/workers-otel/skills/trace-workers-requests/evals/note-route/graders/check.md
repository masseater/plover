---
type: llm
focus: trace
---

The starting Worker is `NOTES_SOLUTIONS.start` in [the fixture](github:masseater/plover/libs/workers-otel/src/skill-tasks.test.fixture.ts).

[The task check](github:masseater/plover/libs/workers-otel/src/skill-tasks-workers.boundary.test.ts) bundles a solution with the `workerd` condition, runs it in a local workerd with the streaming tail Worker of `vitest-otlp`, requests `/notes/7`, and grades two facts from the received spans: a span `GET /notes/:id` with `http.route` exists, and `notes.load` is its child. `NOTES_SOLUTIONS.correct` passes both; `runPromise` (Effect run with `Effect.runPromise`) and `unnamed` (no span around the whole request), the mistakes the skill warns about, and the starting Worker fail. To grade another attempt, add its source to `NOTES_SOLUTIONS` and a case that expects both facts to be true.
