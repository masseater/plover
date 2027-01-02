# dorvelin-gallery

This workspace draws every part and behavior of `@r_masseater/dorvelin` as one small scene, without plover, a theme or a patched `effect`. It is not deployed. `vp dev` lists the scenes, and `?scene=<name>` opens one.

- Import dorvelin only through its published entries. A scene that needs more shows that an export is missing.
- Give each new part a scene, and rows in the `src/gallery/*.test.fixture.ts` tables, so that `src/gallery/gallery.test.ts` checks it in real Chrome with axe, by keyboard and through the agent.
