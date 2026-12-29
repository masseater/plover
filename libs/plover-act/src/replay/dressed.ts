import { Effect } from "effect";

import { NONE } from "#/arithmetic/index.ts";

import type { PaintReader } from "./paint.ts";
import { materializePseudo } from "./pseudo.ts";
import type { Materialized } from "./pseudo.ts";
import { markTokens } from "./sheets.ts";
import type { Theater } from "./theater.ts";
import { quietIn } from "./transitions.ts";

/** @hime5 plover.plover-act.replay.dressed.dress */
interface Dress {
  readonly pseudo: Materialized;
  readonly palette: Readonly<Record<string, string>>;
}

/** @internal */
export const dressed = (
  { stage, reel }: Theater,
  { sheets, paint }: Readonly<{ sheets: readonly CSSStyleSheet[]; paint: PaintReader }>,
): Effect.Effect<Dress> =>
  Effect.map(quietIn(stage), (quiet) => {
    const dress = quiet(() => ({
      pseudo: materializePseudo(stage, sheets),
      palette: markTokens(paint),
    }));
    reel.seek(NONE);
    return dress;
  });
