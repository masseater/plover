import * as parts from "@r_masseater/plover/ui";
import { Array as Arr, Record as Rec, String as Str, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { REPLACEMENTS } from "./theme-findings.ts";

const partsNamed = (replacement: string): readonly string[] =>
  pipe(replacement, Str.replaceAll(" or ", ", "), Str.split(", "));

test("every part named in place of a raw element is one an app can import", () => {
  const replacements = Arr.fromIterable(REPLACEMENTS.values());
  const named = pipe(replacements, Arr.flatMap(partsNamed));

  expect(Arr.difference(named, Rec.keys(parts))).toStrictEqual([]);
});
