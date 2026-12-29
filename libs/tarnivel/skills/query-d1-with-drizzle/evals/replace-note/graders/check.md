---
type: llm
focus: trace
---

[The task check](github:masseater/plover/libs/tarnivel/src/connect-drizzle/replace-note.test.ts), the tests whose names start with `skill task: query-d1-with-drizzle`, runs `replaceNote` on a real D1 database that holds the notes 1 and 2, once with a free id and once with a taken one, and reads the ids that are left.

To grade a solution, run `TARNIVEL_QUERY_D1_WITH_DRIZZLE_CANDIDATE=<module file> vp test run src/connect-drizzle/replace-note.test.ts` in the package directory. Without the variable it grades only the solutions in the test. The reference solution, both writes in `atomically`, passes. The mistake the skill warns about fails: with a delete followed by an insert, the note `from` is lost when the insert fails.
