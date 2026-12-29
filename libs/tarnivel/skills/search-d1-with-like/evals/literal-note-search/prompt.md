A notes table has a search column next to the text. Write a module that exports `noteKey(body)`, the value stored in the search column, and `notePattern(term)`, the pattern bound to `LIKE` for the term a person typed, so that:

- Searching `100%` finds the note `Save 100%` and not the note `1000 yen`.
- Searching `a_b` finds the note `a_b` and not the note `axb`.
- The pattern for a term of 120 characters is at most 50 bytes in UTF-8, because D1 refuses longer patterns.
- Searching `save` finds `Save 100%`.

## Starting files

A project with `@r_masseater/tarnivel` installed and no module yet.
