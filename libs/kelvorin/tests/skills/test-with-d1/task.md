# Give tests a real D1 database

The app keeps notes in D1, and its Drizzle migration is in `migrations/`. Write a module that exports `makeTestD1(migrations)`, which takes the URL of the migrations folder as a string and returns the real D1 database that the tests of the app use, so that:

- The migration is applied, so the `notes` table exists.
- A test that inserts a note and then calls `resetDatabase` finds the table empty, so no test sees the rows of another.

## Starting files

A project with `@r_masseater/kelvorin` and `miniflare` installed, and a `migrations/0000_notes/migration.sql` that creates the `notes` table with a `body` column. The check supplies the folder.

## Check

[The task check](../../../src/skill-tasks.test.ts), the describe block `skill task: test-with-d1`, calls `makeTestD1` with a migrations folder, inserts a note into the `notes` table of its `database`, calls `resetDatabase` and counts the rows.

To grade a solution, run `KELVORIN_TEST_WITH_D1_CANDIDATE=<module file> vp test run src/skill-tasks.test.ts` in the package directory. Without the variable it grades only the solutions in [the fixture](../../../src/skill-tasks.test.fixture.ts). The reference solution, `makeD1` with the migrations folder and `tables: ["notes"]`, passes. The mistakes the skill warns about fail: a `tables` list without `notes` leaves the inserted row after the reset, and a list that names a table the migration does not create fails at the reset.
