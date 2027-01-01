---
type: llm
focus: trace
---

The starting Worker, the browser's service name and an export body are `BROWSER_SOLUTIONS.start`, `BROWSER_SERVICE` and `BROWSER_EXPORT` in [the fixture](github:masseater/plover/libs/workers-otel/src/skill-tasks.test.fixture.ts).

[The task check](github:masseater/plover/libs/workers-otel/src/skill-tasks-workers.boundary.test.ts) runs a solution in a local workerd, posts the export from the same origin, and grades the status and whether an `otlp.span` log line of `notes-web` with the span `documentLoad` reaches the receiver through the tail Worker. `BROWSER_SOLUTIONS.correct` answers `202` and logs it; `workerService` (`service` set to the Worker's name), the mistake the skill warns about, answers `202` and logs nothing, and the starting Worker logs nothing. To grade another attempt, add its source to `BROWSER_SOLUTIONS` and a case that expects `{ status: 202, logged: true }`.
