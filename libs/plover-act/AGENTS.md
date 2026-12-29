# @r_masseater/plover-act

This private workspace turns an act, a scene of a page written in free CSS and JavaScript, into the CSS that plover ships. `@r_masseater/plover` bundles it into its own dist and runs it in its build, so apps never depend on it.

- The rules of `libs/plover/AGENTS.md` apply here too.
- `src/replay/` runs in the page that plays the act and reads what it shows. Everything else runs on Node.js. The two sides share `src/take/`, `src/billing/`, `src/arithmetic/` and `src/swapped/`.
- What an act shows after the conversion must match what its author wrote. When the conversion cannot reproduce something, report it as a problem that names the part and the screen size. Never ship an approximation silently.
