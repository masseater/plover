import type { ActSource, BakedAct, LiveAct } from "@r_masseater/plover-ui/act";
import { flow, Array as Arr, Effect, MutableRef, Option, Record as Rec, pipe } from "effect";

import type { Call, Playbill } from "#/billing/index.ts";
import { steady, theaterOf } from "#/replay/theater/index.ts";
import type { Seek, Theater } from "#/replay/theater/index.ts";
import type { Take } from "#/take/index.ts";

import { bakedTheater } from "./baked.ts";
import { conditionsHeld } from "./conditions.ts";
import { inPage } from "./in-page.ts";
import { liveActs, localeNamed, markupOf, playbillOf } from "./playbill.ts";
import { actSheets, recorded } from "./recorded.ts";

/** @hime5 plover.plover-act.replay.index.company */
const COMPANY = {
  acts: MutableRef.make<Readonly<Record<string, LiveAct>>>({}),
  seek: MutableRef.make<Seek>(() => Effect.void),
};

/** @hime5 plover-act.replay.replay.exported */
type Exported = Readonly<Record<string, unknown>>;

/** @internal */
export const open: (exported: Exported) => Promise<Playbill> = flow(
  (exported: Exported) =>
    Effect.suspend(() => {
      MutableRef.set(COMPANY.acts, liveActs(exported));
      return playbillOf(exported);
    }),
  inPage,
);

/** @internal */
export const conditions: () => Promise<Readonly<Record<string, boolean>>> = flow(
  () => Effect.sync(() => conditionsHeld(actSheets(document))),
  inPage,
);

const markupIn = (source: ActSource, locale: string): Effect.Effect<string> => {
  document.documentElement.lang = locale;
  return markupOf(source, localeNamed(locale));
};

const staged = Effect.fnUntraced(function* staged({
  name,
  locale,
}: Call): Effect.fn.Return<Theater> {
  const source = yield* pipe(
    Rec.get(MutableRef.get(COMPANY.acts), name),
    Effect.fromOption,
    Effect.orDie,
  );
  const markup = yield* markupIn(source, locale);
  const play = Option.fromUndefinedOr(source.play);
  return yield* theaterOf({ markup, seconds: source.clock.seconds, play });
});

/** @internal */
export const record: (call: Call, steps: number) => Promise<Take> = flow(
  (call: Call, steps: number) =>
    staged(call).pipe(Effect.flatMap((theater) => recorded(theater, steps))),
  inPage,
);

const cued = (found: Seek): Effect.Effect<void> =>
  Effect.sync(() => {
    MutableRef.set(COMPANY.seek, found);
  });

/** @internal */
export const rehearse: (call: Call, steps: number) => Promise<void> = flow(
  (call: Call, steps: number) =>
    staged(call).pipe(
      Effect.flatMap(({ start, seek }) => cued(steady(seek, steps)).pipe(Effect.andThen(start))),
    ),
  inPage,
);

/** @internal */
export const show: (source: BakedAct, css: readonly string[], locale: string) => Promise<void> =
  flow(
    (source: BakedAct, css: readonly string[], locale: string) =>
      markupIn(source, locale).pipe(
        Effect.flatMap((markup) => bakedTheater(markup, Arr.join(css, "\n"))),
        Effect.flatMap(cued),
      ),
    inPage,
  );

/** @internal */
export const seek: (part: number) => Promise<void> = flow(
  (part: number) => MutableRef.get(COMPANY.seek)(part),
  inPage,
);
