import { Array as Arr, Effect, String as Str, pipe } from "effect";

import type { Take } from "#/take/index.ts";

import { castProblems } from "./cast.ts";
import { conditionsAsked, conditionsHeld } from "./conditions.ts";
import { filmOf } from "./film.ts";
import { paintReader } from "./paint.ts";
import { materializePseudo } from "./pseudo.ts";
import { fontTokens, markTokens } from "./sheets.ts";
import type { Theater } from "./theater.ts";
import { watched } from "./watched.ts";

/** @hime5 plover.plover-act.replay.recorded.act-sheets */
const ACT_SHEETS = "/acts/";

/** @internal */
export const actSheets = (): readonly CSSStyleSheet[] =>
  pipe(
    [...document.styleSheets],
    Arr.filter(({ href }) => Str.includes(ACT_SHEETS)(href ?? "")),
  );

/** @internal */
export const recorded = (theater: Theater, steps: number): Effect.Effect<Take> =>
  Effect.gen(function* recording() {
    const sheets = actSheets();
    const pseudo = materializePseudo(theater.stage, sheets);
    const paint = paintReader();
    const palette = markTokens(paint);
    const watch = watched(theater, [
      ...conditionsAsked(theater.stage, sheets),
      ...pseudo.sightings,
    ]);
    const film = yield* filmOf(watch.theater, { paint, steps });
    const { width, height } = theater.stage.getBoundingClientRect();
    const written = [...pseudo.problems, ...watch.problems()];
    const problems = [...written, ...castProblems(theater.stage), ...theater.reel.problems];
    return {
      width,
      height,
      parts: film.parts,
      shots: film.shots,
      palette,
      fonts: fontTokens(),
      holds: conditionsHeld(sheets),
      problems: [...problems, ...film.problems],
    };
  });
