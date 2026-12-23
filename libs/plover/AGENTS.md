# @r_masseater/plover

This workspace is a full-stack framework for Effect UI apps that run on Cloudflare Workers.

- plover owns every Cloudflare pitfall an app could fall into: handle it by design, or fail the build or the start with a message that says the fix.
- Cloudflare Workers support is mandatory. Test every change by building `apps/plover-todo` and running it in Miniflare.
- An app outside this repository installs plover from npm, so the tests that build a small app install the packed package from `dist`. `vp run test` packs it first; run `vp run build` before you run one of those tests alone.
- Measurement is plover's basic principle: plover measures everything it can measure in the Worker and the browser by itself, without the app asking. When a new kind of signal becomes measurable, add it. A change that stops any of those signals is a regression, and `apps/plover-todo` checks them end to end.
- When you change how an app uses the framework, update the skill in `libs/plover-skills/skills/`. The package itself ships only <skill:@r_masseater/plover#start-plover-app>, because every shipped skill needs a task with a grader.
- The value of a framework today is that apps get a good experience without asking for it. Whatever every app would end up building to meet ordinary requirements belongs in plover as a default behavior, not in the app and not in a skill. Prefetching the data of the page a link leads to, loading the next page of an infinite list, and optimistic updates of the data a command changes all happen without the app calling anything for them; an app only opts out.
- plover aims to be the framework that does the most on its own. What an ordinary app needs and plover can decide alone, plover does by default. What only the app can supply, such as the 404 page, the error page, page titles and descriptions, icons and whether the app is public, is required: by the type of `pages()` first, and by a build check of the written output where a type cannot express it. An app that leaves one out fails to type-check or to build, never ships without it.
- Names are derived, never written by hand. A query's or command's key comes from its class name, so the app does not repeat it as a string.
- The skills in `libs/plover-skills/skills/` cover only the API plover itself adds. How to use Effect, Effect UI, Alchemy or Cloudflare as they are is not a plover skill. When a procedure is frequent enough to need a skill, make it a feature of plover instead and delete the skill.
- Apps run on Effect UI and plover only, with no React runtime. Apps draw every part from `@r_masseater/plover/ui`.
- plover must do everything TanStack Start, Elysia and TanStack Query did for the apps: prerendering to static assets, REST URLs and infinite queries. Static sites are plover apps too.
- Write the migration procedure of a breaking API change in <skill:@r_masseater/plover-skills#upgrade-plover-app>.
