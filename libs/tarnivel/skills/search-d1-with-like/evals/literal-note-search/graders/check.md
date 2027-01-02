---
type: llm
focus: trace
---

[The task check](github:masseater/plover/libs/tarnivel/src/build-pattern/skill-tasks.test.ts), the tests whose names start with `skill task: search-d1-with-like`, stores the keys of the four notes in an SQLite table, runs `searchKey LIKE ?` with each pattern and compares the notes found. It also measures the byte length of the pattern for the long term.

To grade a solution, run `TARNIVEL_SEARCH_D1_WITH_LIKE_CANDIDATE=<module file> vp test run src/build-pattern/skill-tasks.test.ts` in the package directory. Without the variable it grades only the solutions in [the fixture](github:masseater/plover/libs/tarnivel/src/build-pattern/skill-tasks.test.fixture.ts). The reference solution, `searchKeyOf` and `containingPattern`, passes. The mistakes the skill warns about fail: a pattern written as `%${term}%` finds `1000 yen` for `100%` and is longer than 50 bytes for the long term, and a converted pattern against an unconverted key does not find `Save 100%`.
