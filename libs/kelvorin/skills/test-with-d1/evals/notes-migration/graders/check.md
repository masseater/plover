---
type: llm
focus: trace
---

[The task check](github:masseater/plover/libs/kelvorin/src/fake-d1/skill-tasks.test.ts), the describe block `skill task: test-with-d1`, calls `makeTestD1` with a migrations folder, inserts a note into the `notes` table of its `database`, calls `resetDatabase` and counts the rows.

To grade a solution, run `KELVORIN_TEST_WITH_D1_CANDIDATE=<module file> vp test run src/fake-d1/skill-tasks.test.ts` in the package directory. Without the variable it grades only the solutions in [the fixture](github:masseater/plover/libs/kelvorin/src/fake-d1/skill-tasks.test.fixture.ts). The reference solution, `makeD1` with the migrations folder and `tables: ["notes"]`, passes. The mistakes the skill warns about fail: a `tables` list without `notes` leaves the inserted row after the reset, and a list that names a table the migration does not create fails at the reset.
