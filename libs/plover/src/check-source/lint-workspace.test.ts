import { Array as Arr, Effect, FileSystem, Path, Record as Rec, pipe } from "effect";
import type { PlatformError, Scope } from "effect";
import { expect, test } from "vite-plus/test";

import { nodeServices } from "#/node-files/index.ts";

import { designGate } from "./design-system-only.ts";
import { lintsIn, workspacesUnder } from "./lint-workspace.ts";
import { rawConsoleGate } from "./raw-console.ts";

/** @hime5 plover.lint-workspace.test.dependent */
const DEPENDENT = '{ "dependencies": { "@r_masseater/plover": "*" } }';

/** @hime5 plover.lint-workspace.test.files */
const FILES: Readonly<Record<string, string>> = {
  "package.json": "{}",
  "tools/src/tool.ts": "",
  "tools/package.json": "{}",
  "parts/package.json": DEPENDENT,
  "parts/src/part.ts": "",
  "parts/src/button.ts": 'import { html } from "@r_masseater/plover/ui";',
  "static/package.json": DEPENDENT,
  "static/src/draw.ts": 'import "./plover.ts"; import "@r_masseater/plover-skills";',
  "site/package.json": DEPENDENT,
  "site/src/app.ts": 'import "./page.ts";',
  "site/src/page.ts": 'export { both } from "#/both.ts";',
  "site/src/page.test.ts": "",
  "site/src/both.ts": "",
  "site/src/moves.ts": "",
  "site/src/intro.act.ts": 'import "./moves.ts"; import "#/both.ts";',
  "site/vite.config.ts": "",
};

/** @hime5 plover.lint-workspace.test.repository */
const repository: Effect.Effect<
  string,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> = Effect.gen(function* written() {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fs.makeTempDirectoryScoped();
  const write = ([name, code]: readonly [string, string]): Effect.Effect<
    void,
    PlatformError.PlatformError
  > => {
    const file = path.join(root, name);
    return fs
      .makeDirectory(path.dirname(file), { recursive: true })
      .pipe(Effect.andThen(fs.writeFileString(file, code)));
  };
  yield* Effect.forEach(Rec.toEntries(FILES), write, { concurrency: 1, discard: true });
  return root;
});

const readIn = (
  root: string,
  directory: string,
): Effect.Effect<
  Readonly<Record<"console" | "design", readonly string[]>>,
  never,
  FileSystem.FileSystem | Path.Path
> =>
  workspacesUnder(directory).pipe(
    Effect.map((workspaces) => {
      const lints = lintsIn(workspaces);
      const files = Rec.keys(FILES);
      return {
        console: pipe(
          files,
          Arr.filter((file) => lints(rawConsoleGate, `${root}/${file}`)),
        ),
        design: pipe(
          files,
          Arr.filter((file) => lints(designGate, `${root}/${file}`)),
        ),
      };
    }),
  );

test("lint reads the sources that the build of an app reads, from the repository and from the app", () =>
  Effect.gen(function* read() {
    const root = yield* repository;
    const site = ["site/src/app.ts", "site/src/page.ts", "site/src/both.ts"];
    const whole = yield* readIn(root, root);
    const own = yield* readIn(root, `${root}/site`);

    expect(whole).toStrictEqual({
      console: site,
      design: ["parts/src/part.ts", "parts/src/button.ts", ...site],
    });
    expect(own).toStrictEqual({ console: site, design: site });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));
