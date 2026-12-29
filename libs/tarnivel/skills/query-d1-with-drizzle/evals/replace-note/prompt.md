A `notes` table has a primary key `id` and a `title`. Write a module that exports `replaceNote(database, from, to)`, which takes a D1 database, the id of the note to remove and the note to store in its place, and returns an Effect, so that:

- After it succeeds, the note `from` is gone and the note `to` is stored.
- When `to` cannot be stored because its id is taken, the Effect fails and the note `from` is still there.

## Starting files

A project with `@r_masseater/tarnivel`, `@effect/sql-d1`, `drizzle-orm` and `effect` installed. The check supplies the database.
