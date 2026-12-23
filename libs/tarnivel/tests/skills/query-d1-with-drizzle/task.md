# Replace a note on D1 in one step

A `notes` table has a primary key `id` and a `title`. Write a module that exports `replaceNote(database, from, to)`, which takes a D1 database, the id of the note to remove and the note to store in its place, and returns an Effect, so that:

- After it succeeds, the note `from` is gone and the note `to` is stored.
- When `to` cannot be stored because its id is taken, the Effect fails and the note `from` is still there.

## Starting files

A project with `@r_masseater/tarnivel`, `@effect/sql-d1`, `drizzle-orm` and `effect` installed. The check supplies the database.

## Check

[The task check](../../../src/connect-drizzle/replace-note.test.ts), the tests whose names start with `skill task: query-d1-with-drizzle`, runs `replaceNote` on a real D1 database that holds the notes 1 and 2, once with a free id and once with a taken one, and reads the ids that are left.

To grade a solution, run `TARNIVEL_QUERY_D1_WITH_DRIZZLE_CANDIDATE=<module file> vp test run src/connect-drizzle/replace-note.test.ts` in the package directory. Without the variable it grades only the solutions in the test. The reference solution, both writes in `atomically`, passes. The mistake the skill warns about fails: with a delete followed by an insert, the note `from` is lost when the insert fails.
