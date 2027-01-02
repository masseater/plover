import { Array as Arr, Effect, String as Str, pipe } from "effect";

import { castProblems, filmOf } from "#/replay/film/index.ts";
import type { Theater } from "#/replay/theater/index.ts";
import type { Take } from "#/take/index.ts";

import { conditionsAsked, conditionsHeld } from "./conditions.ts";
import { dressed } from "./dressed.ts";
import { paintReader } from "./paint.ts";
import { fontTokens } from "./sheets.ts";
import { watched } from "./watched.ts";

/** @hime5 plover.plover-act.replay.recorded.act-sheets */
const ACT_SHEETS = "/acts/";

/** @internal */
export const actSheets = (document: Document): readonly CSSStyleSheet[] =>
  pipe(
    [...document.styleSheets],
    Arr.filter(({ href }) => Str.includes(ACT_SHEETS)(href ?? "")),
  );

/** @internal */
export const recorded = Effect.fnUntraced(function* recorded(
  theater: Theater,
  steps: number,
): Effect.fn.Return<Take> {
  const sheets = actSheets(document);
  const paint = paintReader(document);
  const { pseudo, palette } = yield* dressed(theater, { sheets, paint });
  const watch = watched(theater, [...conditionsAsked(theater.stage, sheets), ...pseudo.sightings]);
  const film = yield* filmOf(watch.theater, { paint, steps });
  const { width, height } = theater.stage.getBoundingClientRect();
  const written = [...pseudo.problems, ...watch.problems()];
  const problems = [...written, ...castProblems(theater.stage), ...theater.reel.problems()];
  return {
    width,
    height,
    parts: film.parts,
    shots: film.shots,
    palette,
    fonts: fontTokens(document),
    holds: conditionsHeld(sheets),
    problems: [...problems, ...film.problems],
  };
});
