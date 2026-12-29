import { Array as Arr, Effect, Option, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import {
  onlyReexports,
  pageImportOf,
  pageModule,
  withBundledPages,
  withFetchedPages,
} from "./split-source.ts";

/** @hime5 plover.split-source.test.file */
const FILE = "/app/src/app.ts";

const source = (lines: readonly string[]): string => pipe(lines, Arr.join("\n"));

/** @hime5 plover.split-source.test.app */
const APP = source([
  'import { page, pages } from "@r_masseater/plover";',
  'import { AboutPage, brand, HomePage as Home } from "#/screens.ts";',
  'import StoryPage from "./story.ts";',
  "export const app = pages(Routes, {",
  "  pages: {",
  "    Home: page(Home, { head }),",
  "    About: page(AboutPage, { head: () => brand }),",
  "    Story: page(StoryPage, { head }),",
  "  },",
  "});",
]);

const codeOf = (rewrite: typeof withFetchedPages, code: string): Effect.Effect<string> =>
  rewrite(FILE, code).pipe(
    Effect.map(Option.match({ onNone: () => "", onSome: (written) => written.code })),
  );

test("the browser build fetches each page on its own and keeps what else an import brings", () =>
  Effect.gen(function* fetching() {
    const code = yield* codeOf(withFetchedPages, APP);

    expect(code).toBe(
      source([
        'import { deferredPage as ploverDeferredPage } from "@r_masseater/plover";',
        'import { page, pages } from "@r_masseater/plover";',
        'import { brand } from "#/screens.ts";',
        "",
        "export const app = pages(Routes, {",
        "  pages: {",
        '    Home: page(ploverDeferredPage("Home", () => import("plover:page/Home").then(({ page }) => page)), { head }),',
        '    About: page(ploverDeferredPage("AboutPage", () => import("plover:page/AboutPage").then(({ page }) => page)), { head: () => brand }),',
        '    Story: page(ploverDeferredPage("StoryPage", () => import("plover:page/StoryPage").then(({ page }) => page)), { head }),',
        "  },",
        "});",
      ]),
    );
  }).pipe(Effect.runPromise));

test("the Worker build gives a page the same name but keeps it in the bundle", () =>
  Effect.gen(function* bundling() {
    const code = yield* codeOf(withBundledPages, APP);

    expect(code).toContain('import { AboutPage, brand, HomePage as Home } from "#/screens.ts";');
    expect(code).toContain(
      'About: page(ploverDeferredPage("AboutPage", () => Promise.resolve(AboutPage)), {',
    );
  }).pipe(Effect.runPromise));

test("a page that the app also uses elsewhere, or that it did not import, stays as it is", () =>
  Effect.gen(function* kept() {
    const code = source([
      'import { page } from "@r_masseater/plover";',
      'import { HomePage } from "#/screens.ts";',
      "const LocalPage = make();",
      "export const home = page(HomePage, { head: () => HomePage.title });",
      "export const local = page(LocalPage, { head });",
    ]);
    const written = yield* withFetchedPages(FILE, code);

    expect(written).toStrictEqual(Option.none());
  }).pipe(Effect.runPromise));

test("the module of a page exports what the app imported", () =>
  Effect.gen(function* loaded() {
    const { exported, source: from } = yield* pageImportOf(FILE, APP, "Home").pipe(
      Effect.flatMap(Effect.fromOption),
    );
    const code = yield* pageModule(exported, from);
    const missing = yield* pageImportOf(FILE, APP, "Missing");

    expect(code).toBe('export { HomePage as page } from "#/screens.ts";\n');
    expect(missing).toStrictEqual(Option.none());
  }).pipe(Effect.runPromise));

test("only a file that re-exports and does nothing else can be left out", () =>
  Effect.gen(function* barrels() {
    const answers = yield* Effect.forEach(
      [
        'export { A } from "./a.ts";\nexport * from "./b.ts";',
        'import "./sheet.css";\nexport { A } from "./a.ts";',
        "export const a = 1;",
      ],
      (code) => onlyReexports(FILE, code),
      { concurrency: 1 },
    );

    expect(answers).toStrictEqual([true, false, false]);
  }).pipe(Effect.runPromise));
