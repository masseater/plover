# Keep the state of a Select

An Effect UI app shows a `Select` of `@r_masseater/dorvelin` in which several fruits can be picked. Write a module that exports `stored`, a function that takes the state `{ open, fruits }` and an event of `SelectEvents` and returns the next state, so that:

- The list opens when the part asks to open it and closes when it asks to close it.
- The picked fruits are stored as a list.
- Every other event leaves the state as it was.

## Starting files

A project with `@r_masseater/dorvelin` and `effect` installed and no module yet.

## Check

[The task check](../../../src/skill-tasks.test.ts), the describe block `skill task: use-dorvelin-parts`, sends the events of one visit to `stored` and compares the state after each one.

To grade a solution, run `DORVELIN_USE_PARTS_CANDIDATE=<module file> vp test run src/skill-tasks.test.ts` in the package directory. Without the variable it grades only the solutions in [the fixture](../../../src/skill-tasks.test.fixture.ts). The reference solution handles all three requests and passes. The mistake the skill warns about fails: a `stored` that ignores `RequestedOpen` leaves the list closed.
