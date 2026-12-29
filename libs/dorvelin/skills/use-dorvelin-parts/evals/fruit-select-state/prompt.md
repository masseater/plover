An Effect UI app shows a `Select` of `@r_masseater/dorvelin` in which several fruits can be picked. Write a module that exports `stored`, a function that takes the state `{ open, fruits }` and an event of `SelectEvents` and returns the next state, so that:

- The list opens when the part asks to open it and closes when it asks to close it.
- The picked fruits are stored as a list.
- Every other event leaves the state as it was.

## Starting files

A project with `@r_masseater/dorvelin` and `effect` installed and no module yet.
