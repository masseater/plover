A settings page holds a field with an API key and a button that deletes the project. An agent may operate the page but must never read the key, and a person must confirm the deletion. Write a module that exports `guard`, an object with:

- `key`, the attributes for the element around the API key field.
- `danger`, the attributes for the element around the delete button, with a sentence that tells the person what happens.
- `options`, the options for `makeAgent`.

## Starting files

A project with `@r_masseater/dorvelin` and `effect` installed and no module yet.
