import { Array as Arr, Context, Fiber, Option, pipe } from "effect";
import type { Scheduler } from "effect";

/**
 * @hime5 plover.locale.plural-category
 * @stability experimental
 */
export type PluralCategory = "zero" | "one" | "two" | "few" | "many" | "other";

/** @stability experimental */
export type Other = Extract<PluralCategory, "other">;

/** @stability experimental */
export type OneOther = Extract<PluralCategory, "one" | "other">;

/** @stability experimental */
export type OneManyOther = Extract<PluralCategory, "one" | "many" | "other">;

/** @stability experimental */
export type NoZeroTwo = Exclude<PluralCategory, "zero" | "two">;

/** @stability experimental */
export type NoZeroFewMany = Exclude<PluralCategory, "zero" | "few" | "many">;

/** @stability experimental */
export type NoZeroMany = Exclude<PluralCategory, "zero" | "many">;

/** @stability experimental */
export type ManyOther = Extract<PluralCategory, "many" | "other">;

/**
 * @hime5 plover.locale.plural-categories
 * @stability experimental
 */
export interface PluralCategories {
  readonly ja: Other;
  readonly en: OneOther;
  readonly zh: Other;
  readonly ko: Other;
  readonly fr: OneManyOther;
  readonly de: OneOther;
  readonly es: OneManyOther;
  readonly pt: OneManyOther;
  readonly it: OneManyOther;
  readonly ru: NoZeroTwo;
  readonly ar: PluralCategory;
  readonly he: NoZeroFewMany;
  readonly fa: OneOther;
  readonly ur: OneOther;
}

/**
 * @hime5 plover.locale.ordinal-categories
 * @stability experimental
 */
export interface OrdinalCategories {
  readonly ja: Other;
  readonly en: NoZeroMany;
  readonly zh: Other;
  readonly ko: Other;
  readonly fr: OneOther;
  readonly de: Other;
  readonly es: Other;
  readonly pt: Other;
  readonly it: ManyOther;
  readonly ru: Other;
  readonly ar: Other;
  readonly he: Other;
  readonly fa: Other;
  readonly ur: Other;
}

/** @stability experimental */
export type Bcp47Locale = keyof PluralCategories;

/**
 * @hime5 plover.locale.pseudo-locale
 * @stability experimental
 */
export const PSEUDO_LOCALE = "x-pseudo";

/** @stability experimental */
export const pseudoLocale = (): typeof PSEUDO_LOCALE => PSEUDO_LOCALE;

/**
 * @hime5 plover.locale.shown-locale
 * @stability experimental
 */
export type ShownLocale = Bcp47Locale | typeof PSEUDO_LOCALE;

/**
 * @hime5 plover.locale.direction
 * @stability experimental
 */
export type Direction = "ltr" | "rtl";

/** @hime5 plover.locale.right-to-left */
const RIGHT_TO_LEFT: readonly ShownLocale[] = ["ar", "he", "fa", "ur"];

/** @stability experimental */
export const directionOf = (locale: ShownLocale): Direction => {
  if (Arr.contains(RIGHT_TO_LEFT, locale)) {
    return "rtl";
  }
  return "ltr";
};

/**
 * @hime5 plover.locale.current-locale
 * @stability experimental
 */
export const CurrentLocale = Context.Reference<Option.Option<ShownLocale>>("plover/CurrentLocale", {
  defaultValue: Option.none,
});

/** @hime5 plover.locale.browser-locale */
const browserLocale: { current: Option.Option<ShownLocale> } = { current: Option.none() };

/** @hime5 plover.locale.flushed-locale */
const flushedLocale: { current: Option.Option<ShownLocale> } = { current: Option.none() };

/**
 * @hime5 plover.locale.render-executor
 * @internal
 */
export interface RenderExecutor {
  readonly scheduler?: Scheduler.Scheduler;
  readonly schedule: (task: () => void) => void;
}

/**
 * @hime5 plover.locale.ui-executor
 * @internal
 */
export const UiExecutor = Context.Reference<RenderExecutor>("effect/ui/internal/Executor", {
  defaultValue: () => ({
    schedule: (task): void => {
      queueMicrotask(task);
    },
  }),
});

const flushedIn = (locale: ShownLocale, task: () => void) => (): void => {
  const before = flushedLocale.current;
  flushedLocale.current = Option.some(locale);
  task();
  flushedLocale.current = before;
};

/** @internal */
export const localizedExecutor = (locale: ShownLocale): RenderExecutor => ({
  schedule: (task): void => {
    queueMicrotask(flushedIn(locale, task));
  },
});

/** @internal */
export const setBrowserLocale = (locale: ShownLocale): void => {
  browserLocale.current = Option.some(locale);
};

/** @internal */
export const currentLocale = (): Option.Option<ShownLocale> =>
  pipe(
    Option.fromUndefinedOr(Fiber.getCurrent()),
    Option.flatMap((fiber) => fiber.getRef(CurrentLocale)),
    Option.orElse(() => flushedLocale.current),
    Option.orElse(() => browserLocale.current),
  );

/** @internal */
export const documentLangOf = (shown: ShownLocale, defaultLocale: ShownLocale): string => {
  if (shown === PSEUDO_LOCALE) {
    return `${defaultLocale}-${PSEUDO_LOCALE}`;
  }
  return shown;
};

/** @internal */
export const setPageLocale = (locales: readonly ShownLocale[], fallback: ShownLocale): void => {
  const { lang } = document.documentElement;
  const candidates: readonly ShownLocale[] = [PSEUDO_LOCALE, ...locales];
  setBrowserLocale(
    pipe(
      candidates,
      Arr.findFirst((locale) => documentLangOf(locale, fallback) === lang),
      Option.getOrElse(() => fallback),
    ),
  );
};
