import { Array as Arr, Option, Predicate, Record as Rec, String as Str, pipe } from "effect";

import type { Bcp47Locale, OrdinalCategories, PluralCategories, PluralCategory } from "./locale.ts";

/**
 * @hime5 plover.message.arg
 * @stability experimental
 */
export type Arg = string | number;

/** @stability experimental */
export type Placeholders<Template extends string> =
  Template extends `${string}{$${infer Name}}${infer Rest}` ? Name | Placeholders<Rest> : never;

/** @stability experimental */
export type ArgsOf<Template extends string> = Readonly<Record<Placeholders<Template>, Arg>>;

/**
 * @hime5 plover.message.count-kind
 * @stability experimental
 */
export type CountKind = "cardinal" | "ordinal";

/** @stability experimental */
export interface Counted<
  On extends string = string,
  Variants extends Readonly<Partial<Record<PluralCategory, string>>> = Readonly<
    Partial<Record<PluralCategory, string>>
  >,
  Kind extends CountKind = CountKind,
> {
  readonly _tag: "Counted";
  readonly kind: Kind;
  readonly on: On;
  readonly variants: Variants;
}

/** @stability experimental */
export interface Chosen<
  On extends string = string,
  Variants extends Readonly<Record<string, string>> = Readonly<Record<string, string>>,
> {
  readonly _tag: "Chosen";
  readonly on: On;
  readonly variants: Variants;
}

/**
 * @hime5 plover.message.message
 * @stability experimental
 */
export type Message = string | Counted | Chosen;

/** @stability experimental */
export type VariantArgs<Variants> = {
  readonly [Key in keyof Variants]: Variants[Key] extends string ? ArgsOf<Variants[Key]> : never;
}[keyof Variants];

/** @stability experimental */
export type Merged<Union> = (Union extends unknown ? (on: Union) => void : never) extends (
  on: infer Both,
) => void
  ? Both
  : never;

/** @stability experimental */
export type MessageArgs<Shown> = Shown extends string
  ? ArgsOf<Shown>
  : Shown extends Counted<infer On, infer Variants>
    ? Readonly<Record<On, number>> & Merged<VariantArgs<Variants>>
    : Shown extends Chosen<infer On, infer Variants>
      ? Readonly<Record<On, string>> & Merged<VariantArgs<Variants>>
      : never;

/** @stability experimental */
export type CategoriesOf<Locale extends Bcp47Locale, Shown> =
  Shown extends Counted<string, Readonly<Partial<Record<PluralCategory, string>>>, "ordinal">
    ? OrdinalCategories[Locale]
    : PluralCategories[Locale];

const counted =
  <Kind extends CountKind>(kind: Kind) =>
  <
    const On extends string,
    const Variants extends Readonly<Partial<Record<PluralCategory, string>>>,
  >(
    on: On,
    variants: Variants,
  ): Counted<On, Variants, Kind> => ({ _tag: "Counted", kind, on, variants });

/** @stability experimental */
export const textMessage = <const Template extends string>(template: Template): Template =>
  template;

/** @stability experimental */
export const pluralMessage = counted("cardinal");

/** @stability experimental */
export const ordinalMessage = counted("ordinal");

/** @stability experimental */
export const selectMessage = <
  const On extends string,
  const Variants extends Readonly<Record<string, string>> & { readonly other: string },
>(
  on: On,
  variants: Variants,
): Chosen<On, Variants> => ({ _tag: "Chosen", on, variants });

/** @hime5 plover.message.open */
const OPEN = "{$";

/** @hime5 plover.message.close */
const CLOSE = "}";

/** @hime5 plover.message.other */
const OTHER = "other";

/**
 * @hime5 plover.message.filling
 * @internal
 */
export interface Filling {
  readonly locale: string;
  readonly args: Readonly<Record<string, unknown>>;
}

const shownArg = (locale: string, value: unknown): string => {
  if (Predicate.isNumber(value)) {
    return new Intl.NumberFormat(locale).format(value);
  }
  if (Predicate.isString(value)) {
    return value;
  }
  return "";
};

const filledPart =
  ({ locale, args }: Filling) =>
  (part: string): string => {
    const [name, ...rest] = Str.split(CLOSE)(part);
    return `${shownArg(locale, args[name])}${pipe(rest, Arr.join(CLOSE))}`;
  };

/** @internal */
export const filled = (template: string, filling: Filling): string => {
  const [head, ...parts] = Str.split(OPEN)(template);
  return `${head}${pipe(parts, Arr.map(filledPart(filling)), Arr.join(""))}`;
};

const variantOf = (
  variants: Readonly<Record<string, string | undefined>>,
  chosen: string,
): string =>
  pipe(
    Rec.get(variants, chosen),
    Option.flatMap(Option.fromUndefinedOr),
    Option.orElse(() => pipe(Rec.get(variants, OTHER), Option.flatMap(Option.fromUndefinedOr))),
    Option.getOrElse(() => ""),
  );

const countedCategory = (locale: string, shown: Counted, value: unknown): string => {
  if (Predicate.isNumber(value)) {
    return new Intl.PluralRules(locale, { type: shown.kind }).select(value);
  }
  return OTHER;
};

/** @internal */
export const templateOf = (shown: Message, { locale, args }: Filling): string => {
  if (Predicate.isString(shown)) {
    return shown;
  }
  if (Predicate.isTagged(shown, "Counted")) {
    return variantOf(shown.variants, countedCategory(locale, shown, args[shown.on]));
  }
  return variantOf(shown.variants, shownArg(locale, args[shown.on]));
};
