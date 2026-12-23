import * as dorvelin from "@r_masseater/dorvelin";
import { Array as Arr, pipe, Predicate, Record as Rec } from "effect";
import * as kit from "effect/ui/kit";
import { expect, test } from "vite-plus/test";

import { THEMED_PARTS } from "./themed-parts.ts";

/** @hime5 plover.themed-parts.test.drawing-name */
const DRAWING_NAME = /^(?:[A-Z]|make)/u;

/** @hime5 plover.themed-parts.test.not-drawn */
const NOT_DRAWN = ["Confirmer"];

/** @hime5 plover.themed-parts.test.themed */
const themed: readonly string[] = THEMED_PARTS;

test("every part of dorvelin is one that plover draws with the theme", () => {
  const drawn = pipe(
    Rec.keys(dorvelin),
    Arr.filter((name) => DRAWING_NAME.test(name)),
    Arr.difference(NOT_DRAWN),
  );

  expect(pipe(drawn, Arr.difference(themed))).toStrictEqual([]);
});

test("every themed part is a part of dorvelin or the kit", () => {
  const unknown = pipe(
    themed,
    Arr.filter(
      (name) => !Predicate.hasProperty(dorvelin, name) && !Predicate.hasProperty(kit, name),
    ),
  );

  expect(unknown).toStrictEqual([]);
});
