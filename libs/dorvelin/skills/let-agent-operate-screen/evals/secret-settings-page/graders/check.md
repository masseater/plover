---
type: llm
focus: trace
---

[The task check](github:masseater/plover/libs/dorvelin/src/skill-tasks.test.ts), the describe block `skill task: let-agent-operate-screen`, reads the attributes and the options of `guard`.

To grade a solution, run `DORVELIN_LET_AGENT_CANDIDATE=<module file> vp test run src/skill-tasks.test.ts` in the package directory. Without the variable it grades only the solutions in [the fixture](github:masseater/plover/libs/dorvelin/src/skill-tasks.test.fixture.ts). The reference solution uses `agentMarks` for both elements and passes a `confirm`, and passes. The mistakes the skill warns about fail: a guard that relies on `allow` leaves the key readable, and options without `confirm` let nobody press the button.
