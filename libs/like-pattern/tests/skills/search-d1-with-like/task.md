# Search notes with LIKE on D1

A notes table has a search column next to the text. Write a module that exports `noteKey(body)`, the value stored in the search column, and `notePattern(term)`, the pattern bound to `LIKE` for the term a person typed, so that:

- Searching `100%` finds the note `Save 100%` and not the note `1000 yen`.
- Searching `a_b` finds the note `a_b` and not the note `axb`.
- The pattern for a term of 120 characters is at most 50 bytes in UTF-8, because D1 refuses longer patterns.
- Searching `save` finds `Save 100%`.

## Starting files

A project with `@r_masseater/like-pattern` installed and no module yet.

## Check

[The task check](../../../src/skill-tasks.test.ts), the tests whose names start with `skill task: search-d1-with-like`, stores the keys of the four notes in an SQLite table, runs `searchKey LIKE ?` with each pattern and compares the notes found. It also measures the byte length of the pattern for the long term.

To grade a solution, run `LIKE_PATTERN_SEARCH_D1_WITH_LIKE_CANDIDATE=<module file> vp test run src/skill-tasks.test.ts` in the package directory. Without the variable it grades only the solutions in [the fixture](../../../src/skill-tasks.test.fixture.ts). The reference solution, `searchKeyOf` and `containingPattern`, passes. The mistakes the skill warns about fail: a pattern written as `%${term}%` finds `1000 yen` for `100%` and is longer than 50 bytes for the long term, and a converted pattern against an unconverted key does not find `Save 100%`.
