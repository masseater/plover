# @r_masseater/plover-skills

This workspace holds the agent skills for building apps with plover. It is not published to npm: repositories that use plover install the skills from this repository at a pinned commit through the `skills` setting of `vite.config.ts`.

- Only the API plover itself adds belongs in a skill here. How to use Effect, Effect UI, Alchemy or Cloudflare as they are is not a plover skill.
- Move a skill into `libs/plover/skills/` only together with a task in `libs/plover/tests/skills/<skill>/task.md` that has a grader, because the package ships whatever sits there.
- When you change how an app uses the framework, update the skill here.
- Write the migration procedure of a breaking API change in <skill:@r_masseater/plover-skills#upgrade-plover-app>.
