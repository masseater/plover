import type { ActSource, BakedAct, LiveAct } from "@r_masseater/plover-ui/design-system";
import { Array as Arr, Effect, MutableRef, Option, Record as Rec, pipe } from "effect";

import type { Call, Playbill } from "#/billing/index.ts";
import type { Take } from "#/take/index.ts";

import { bakedTheater } from "./baked.ts";
import { inPage } from "./in-page.ts";
import { liveActs, localeNamed, markupOf, playbillOf } from "./playbill.ts";
import { actSheets, recorded } from "./recorded.ts";
import { conditionsHeld } from "./sheets.ts";
import { steady, theaterOf } from "./theater.ts";
import type { Seek, Theater } from "./theater.ts";

/** @internal */
export { compare, contrast, hide, light, partNear, words } from "./sight.ts";
export type { WordsShown } from "./words.ts";

/** @hime5 plover.plover-act.replay.index.company */
const COMPANY = {
  acts: MutableRef.make<Readonly<Record<string, LiveAct>>>({}),
  seek: MutableRef.make<Seek>(() => Effect.void),
};

/** @internal */
export const open = (exported: Readonly<Record<string, unknown>>): Promise<Playbill> => {
  MutableRef.set(COMPANY.acts, liveActs(exported));
  return inPage(playbillOf(exported));
};

/** @internal */
export const conditions = (): Promise<Readonly<Record<string, boolean>>> =>
  inPage(Effect.sync(() => conditionsHeld(actSheets())));

const markupIn = (source: ActSource, locale: string): Effect.Effect<string> => {
  document.documentElement.lang = locale;
  return markupOf(source, localeNamed(locale));
};

const staged = ({ name, locale }: Call): Effect.Effect<Theater> =>
  Effect.gen(function* theater() {
    const source = yield* pipe(
      Rec.get(MutableRef.get(COMPANY.acts), name),
      Effect.fromOption,
      Effect.orDie,
    );
    const markup = yield* markupIn(source, locale);
    const play = Option.fromUndefinedOr(source.play);
    return theaterOf({ markup, seconds: source.clock.seconds, play });
  });

/** @internal */
export const record = (call: Call, steps: number): Promise<Take> =>
  inPage(staged(call).pipe(Effect.flatMap((theater) => recorded(theater, steps))));

const cued = (found: Seek): Effect.Effect<void> =>
  Effect.sync(() => {
    MutableRef.set(COMPANY.seek, found);
  });

/** @internal */
export const rehearse = (call: Call, steps: number): Promise<void> =>
  inPage(
    staged(call).pipe(
      Effect.flatMap(({ start, seek }) => cued(steady(seek, steps)).pipe(Effect.andThen(start))),
    ),
  );

/** @internal */
export const show = (source: BakedAct, css: readonly string[], locale: string): Promise<void> =>
  inPage(
    markupIn(source, locale).pipe(
      Effect.flatMap((markup) => bakedTheater(markup, Arr.join(css, "\n"))),
      Effect.flatMap(cued),
    ),
  );

/** @internal */
export const seek = (part: number): Promise<void> => inPage(MutableRef.get(COMPANY.seek)(part));
