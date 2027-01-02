import { Effect, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { servesOnlyActs } from "#/app-files/index.ts";

import { withWornSheets } from "./act-preview.ts";

/** @hime5 plover.act-preview.test.importers */
const IMPORTERS: Readonly<Record<string, readonly string[]>> = {
  "helper.ts": ["a.act.ts"],
  "deep.ts": ["helper.ts"],
  "shared.ts": ["a.act.ts", "page.ts"],
  "page.ts": ["app.ts"],
};

const isFree = (id: string): boolean => servesOnlyActs((file) => IMPORTERS[file] ?? [], id);

test("in development an act wears its sheets without a style tag, which the policy blocks", () =>
  expect(
    pipe(
      withWornSheets("/src/a.act.ts", `import "./a.css";\nimport icon from "./i.svg";\n`),
      Effect.map((text) => text.toString()),
      Effect.runPromise,
    ),
  ).resolves.toBe(`import actSheet0 from "./a.css?inline";
if (typeof document !== "undefined") {
  const worn = new CSSStyleSheet();
  worn.replaceSync(actSheet0);
  document.adoptedStyleSheets.push(worn);
}

import icon from "./i.svg";
`));

test("a helper is free of the design rules only while acts alone import it", () => {
  expect(isFree("helper.ts")).toBe(true);
  expect(isFree("deep.ts")).toBe(true);
  expect(isFree("shared.ts")).toBe(false);
});
