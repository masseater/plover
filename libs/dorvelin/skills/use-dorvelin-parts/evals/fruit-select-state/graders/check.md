---
type: llm
focus: trace
---

[The task check](github:masseater/plover/libs/dorvelin/src/skill-tasks.test.ts), the describe block `skill task: use-dorvelin-parts`, sends the events of one visit to `stored` and compares the state after each one.

To grade a solution, run `DORVELIN_USE_PARTS_CANDIDATE=<module file> vp test run src/skill-tasks.test.ts` in the package directory. Without the variable it grades only the solutions in [the fixture](github:masseater/plover/libs/dorvelin/src/skill-tasks.test.fixture.ts). The reference solution handles all three requests and passes. The mistake the skill warns about fails: a `stored` that ignores `RequestedOpen` leaves the list closed.
