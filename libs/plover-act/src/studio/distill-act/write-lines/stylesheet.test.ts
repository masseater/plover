import { expect, test } from "vite-plus/test";

import { styleSheet } from "./stylesheet.ts";

const named = (part: number): string => `p${part}`;

test("a part keeps its font size when only the rules of one screen size count in em", () => {
  const sheet = styleSheet(named, [
    { kind: "rule", part: 0, test: "", props: { "font-size": "var(--act-f0)" } },
    { kind: "rule", part: 0, test: "(orientation: portrait)", props: { "border-radius": "2em" } },
    { kind: "rule", part: 1, test: "", props: { "font-size": "var(--act-f1)", width: "10px" } },
  ]);

  expect(sheet).toStrictEqual([
    ".p0.p0 { font-size: var(--act-f0); }",
    "@container act (orientation: portrait) { .p0.p0 { border-radius: 2em; } }",
    ".p1.p1 { width: 10px; }",
  ]);
});
