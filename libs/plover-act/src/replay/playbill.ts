import { CurrentLocale, PSEUDO_LOCALE, definedLocales } from "@r_masseater/plover-model/i18n";
import type { ShownLocale } from "@r_masseater/plover-model/i18n";
import { CLOCK_KIND, Act } from "@r_masseater/plover-ui/act";
import type { ActClock, ActSource, LiveAct } from "@r_masseater/plover-ui/act";
import { Array as Arr, Effect, Option, Predicate, Record as Rec, Schema, pipe } from "effect";
import { Html, HtmlServer } from "effect/ui/html";

import { ANY_LOCALE } from "#/billing/index.ts";
import type { Billing, Playbill, Telling } from "#/billing/index.ts";

/** @hime5 plover.plover-act.replay.playbill.placard */
const placard = Html.component({
  name: "Placard",
  props: Schema.Struct({}),
  model: Schema.Struct({}),
  message: Schema.Never,
});

/** @hime5 plover.plover-act.replay.playbill.whole-page */
const WHOLE_PAGE = "screen";

const oneTurn = (clock: ActClock): ActClock => {
  if (clock.kind === CLOCK_KIND.looped) {
    return { ...clock, kind: CLOCK_KIND.timed };
  }
  return clock;
};

/** @internal */
export const markupOf = (
  source: ActSource,
  locale: Option.Option<ShownLocale>,
): Effect.Effect<string> =>
  HtmlServer.renderToHtml(
    placard.make({
      init: () => ({}),
      update: ({ model }) => model,
      view: (html) =>
        Act(html.section, { ...source, stage: WHOLE_PAGE, clock: oneTurn(source.clock) }),
    }),
    {},
  ).pipe(
    Effect.map(({ html }) => html),
    Effect.provideService(CurrentLocale, locale),
  );

/** @internal */
export const localeNamed = (name: string): Option.Option<ShownLocale> =>
  pipe(
    [PSEUDO_LOCALE, ...definedLocales()],
    Arr.findFirst((locale) => locale === name),
  );

const isLive: Predicate.Refinement<unknown, LiveAct> = (value): value is LiveAct =>
  Predicate.hasProperty(value, "kind") &&
  value.kind === "live" &&
  Predicate.hasProperty(value, "view");

/** @internal */
export const liveActs = (exported: Readonly<Record<string, unknown>>): Record<string, LiveAct> =>
  pipe(exported, Rec.filter(isLive));

const tellingsOf = (source: LiveAct): Effect.Effect<readonly Telling[]> => {
  const locales = definedLocales();
  if (Arr.isReadonlyArrayEmpty(locales)) {
    return markupOf(source, Option.none()).pipe(
      Effect.map((markup) => [{ locale: ANY_LOCALE, markup }]),
    );
  }
  return Effect.forEach(
    locales,
    (locale) =>
      markupOf(source, Option.some(locale)).pipe(Effect.map((markup) => ({ locale, markup }))),
    { concurrency: 1 },
  );
};

const billingOf = Effect.fnUntraced(function* billingOf([name, source]: readonly [
  string,
  LiveAct,
]): Effect.fn.Return<Billing> {
  const { clock, still, stage = WHOLE_PAGE } = source;
  const tellings = yield* tellingsOf(source);
  const pseudo = yield* markupOf(source, Option.some(PSEUDO_LOCALE));
  return { name, clock, stage, still, tellings, pseudo };
});

/** @internal */
export const playbillOf = (exported: Readonly<Record<string, unknown>>): Effect.Effect<Playbill> =>
  Effect.forEach(Rec.toEntries(liveActs(exported)), billingOf, { concurrency: 1 }).pipe(
    Effect.map((billings) => ({
      billings,
      strangers: pipe(
        Rec.toEntries(exported),
        Arr.filter(([, value]) => !isLive(value)),
        Arr.map(([name]) => name),
      ),
    })),
  );
