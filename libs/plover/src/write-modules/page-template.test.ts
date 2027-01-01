import { Effect, Record as Rec } from "effect";
import { expect, test } from "vite-plus/test";

import { templateFromManifest } from "./page-template.ts";

/** @hime5 plover.page-template.test.manifest */
const MANIFEST = {
  "virtual:plover/client": {
    file: "assets/index.js",
    isEntry: true,
    css: ["assets/index.css"],
    imports: ["_shared.js"],
    dynamicImports: ["../plover:page/HomePage", "../plover:page/StagePage", "src/late.ts"],
  },
  "../plover:page/HomePage": {
    file: "assets/HomePage.js",
    imports: ["virtual:plover/client", "_shared.js", "_field.js"],
  },
  "../plover:page/StagePage": {
    file: "assets/StagePage.js",
    css: ["assets/StagePage.css"],
    imports: ["virtual:plover/client"],
  },
  "src/late.ts": { file: "assets/late.js", css: ["assets/late.css"] },
  "_shared.js": { file: "assets/shared.js", imports: ["virtual:plover/client"] },
  "_field.js": { file: "assets/field.js", css: ["assets/field.css"] },
};

test("a page loads what every page needs plus its own files, and nothing of another page", () =>
  Effect.gen(function* split() {
    const { template, pageTags, screens } = yield* templateFromManifest(MANIFEST, "/", [
      "assets/fonts.css",
    ]);

    expect(template).toContain(
      '<link rel="stylesheet" href="/assets/index.css" /><link rel="stylesheet" href="/assets/late.css" /><link rel="stylesheet" href="/assets/fonts.css" /><link rel="modulepreload" href="/assets/shared.js" /></head>',
    );
    expect(pageTags).toStrictEqual({
      HomePage:
        '<link rel="stylesheet" href="/assets/field.css" /><link rel="modulepreload" href="/assets/HomePage.js" /><link rel="modulepreload" href="/assets/field.js" />',
      StagePage:
        '<link rel="stylesheet" href="/assets/StagePage.css" /><link rel="modulepreload" href="/assets/StagePage.js" />',
    });
    expect(screens).toHaveLength(Rec.size(MANIFEST));
  }).pipe(Effect.runPromise));
