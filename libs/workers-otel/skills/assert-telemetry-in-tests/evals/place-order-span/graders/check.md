---
type: llm
focus: trace
---

The order id is `ORDER_ID` in [the fixture](github:masseater/plover/libs/workers-otel/src/skill-tasks.test.fixture.ts).

[The task check](github:masseater/plover/libs/workers-otel/src/skill-tasks-telemetry.boundary.test.ts) grades a check by running it twice, each time after another span (`warm cache`) has arrived: against code that exports the attribute, where it must pass, and against code that drops it, where it must fail. `waitsForOrder` passes that; `readsFirstSpan` (reading `receivedSpans` and taking the first span), the mistake the skill warns about, fails on the correct code. To grade another attempt, add it as an `OrderCheck` and a case that expects `{ onCorrectCode: true, onBrokenCode: false }`.
