# Let an agent work on a settings page

A settings page holds a field with an API key and a button that deletes the project. An agent may operate the page but must never read the key, and a person must confirm the deletion. Write a module that exports `guard`, an object with:

- `key`, the attributes for the element around the API key field.
- `danger`, the attributes for the element around the delete button, with a sentence that tells the person what happens.
- `options`, the options for `makeAgent`.

## Starting files

A project with `@r_masseater/dorvelin` and `effect` installed and no module yet.

## Check

[The task check](../../../src/skill-tasks.test.ts), the describe block `skill task: let-agent-operate-screen`, reads the attributes and the options of `guard`.

To grade a solution, run `DORVELIN_LET_AGENT_CANDIDATE=<module file> vp test run src/skill-tasks.test.ts` in the package directory. Without the variable it grades only the solutions in [the fixture](../../../src/skill-tasks.test.fixture.ts). The reference solution uses `agentMarks` for both elements and passes a `confirm`, and passes. The mistakes the skill warns about fail: a guard that relies on `allow` leaves the key readable, and options without `confirm` let nobody press the button.
