---
type: llm
focus: trace
---

The starting Worker is `VIDEO_SOLUTIONS.start` in [the fixture](github:masseater/plover/libs/workers-otel/src/skill-tasks.test.fixture.ts).

[The task check](github:masseater/plover/libs/workers-otel/src/skill-tasks-workers.boundary.test.ts) runs a solution in a local workerd and grades four facts from the response headers: `/watch` allows the player origin and has no `Cross-Origin-Embedder-Policy`, `/watch` allows the thumbnail origin, `/api/videos` has `nosniff` and `Cross-Origin-Resource-Policy: same-origin`, and `/legacy` keeps its own policy. `VIDEO_SOLUTIONS.correct` passes all four; `withoutSources` (`securityHeadersFor({})`), the mistake the skill warns about, and the starting Worker fail. To grade another attempt, add its source to `VIDEO_SOLUTIONS` and a case that expects all four facts to be true.
