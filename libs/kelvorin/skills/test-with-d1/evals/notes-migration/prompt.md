The app keeps notes in D1, and its Drizzle migration is in `migrations/`. Write a module that exports `makeTestD1(migrations)`, which takes the URL of the migrations folder as a string and returns the real D1 database that the tests of the app use, so that:

- The migration is applied, so the `notes` table exists.
- A test that inserts a note and then calls `resetDatabase` finds the table empty, so no test sees the rows of another.

## Starting files

A project with `@r_masseater/kelvorin` and `miniflare` installed, and a `migrations/0000_notes/migration.sql` that creates the `notes` table with a `body` column. The check supplies the folder.
