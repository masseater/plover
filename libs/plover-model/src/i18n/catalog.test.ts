import { Effect, Array as Arr, Option, Order, Record as Rec, String as Str, pipe } from "effect";
import { expect, expectTypeOf, test } from "vite-plus/test";

import { defineMessages } from "./catalog.ts";
import type { Checked } from "./catalog.ts";
import { PSEUDO_LOCALE, setBrowserLocale } from "./locale.ts";
import type { Bcp47Locale, OrdinalCategories, PluralCategories, ShownLocale } from "./locale.ts";
import { ordinalMessage, pluralMessage, selectMessage } from "./message.ts";
import type { Arg } from "./message.ts";
import { PSEUDO_OPEN } from "./pseudo.ts";

/** @hime5 plover.catalog.test.messages */
const messages = defineMessages({
  locales: ["en", "ja", "ar"],
  defaultLocale: "en",
  messages: {
    greeting: { en: "Hello, {$name}", ja: "こんにちは、{$name}さん", ar: "مرحبا {$name}" },
    items: {
      en: pluralMessage("count", { one: "{$count} item", other: "{$count} items" }),
      ja: pluralMessage("count", { other: "{$count} 件" }),
      ar: pluralMessage("count", {
        zero: "لا شيء",
        one: "عنصر",
        two: "عنصران",
        few: "{$count} عناصر",
        many: "{$count} عنصرًا",
        other: "{$count} عنصر",
      }),
    },
    place: {
      en: ordinalMessage("rank", {
        one: "{$rank}st",
        two: "{$rank}nd",
        few: "{$rank}rd",
        other: "{$rank}th",
      }),
      ja: ordinalMessage("rank", { other: "{$rank} 位" }),
      ar: ordinalMessage("rank", { other: "{$rank}" }),
    },
    pronoun: {
      en: selectMessage("kind", { person: "they", other: "it" }),
      ja: selectMessage("kind", { person: "その人", other: "それ" }),
      ar: selectMessage("kind", { person: "هم", other: "هو" }),
    },
    terms: {
      en: "By reading on you accept the {#terms}terms of {$site}{/terms}.",
      ja: "読み進めると{#terms}{$site} の規約{/terms}に同意したことになる。",
      ar: "{#terms}شروط {$site}{/terms}",
    },
  },
});

const inLocale =
  (locale: ShownLocale) =>
  <Shown>(shown: () => Shown): Shown =>
    setBrowserLocale(locale).pipe(Effect.map(shown), Effect.runSync);

type Pair = Extract<Bcp47Locale, "en" | "ja">;

/** @hime5 plover.catalog.test.several-items */
const SEVERAL_ITEMS = 3;

/** @hime5 plover.catalog.test.twenty-two */
const TWENTY_TWO = 22;

test("a message is shown in the locale of the request", () => {
  expect(inLocale("ja")(() => messages.text("greeting", { name: "花子" }))).toBe(
    "こんにちは、花子さん",
  );
  expect(inLocale("en")(() => messages.text("greeting", { name: "Ann" }))).toBe("Hello, Ann");
});

test("plural, ordinal and select pick the variant the locale's rules ask for", () => {
  const english = inLocale("en");

  expect(english(() => messages.text("items", { count: 1 }))).toBe("1 item");
  expect(english(() => messages.text("items", { count: SEVERAL_ITEMS }))).toBe("3 items");
  expect(english(() => messages.text("place", { rank: TWENTY_TWO }))).toBe("22nd");
  expect(english(() => messages.text("pronoun", { kind: "person" }))).toBe("they");
  expect(english(() => messages.text("pronoun", { kind: "robot" }))).toBe("it");
  expect(inLocale("ar")(() => messages.text("items", { count: 2 }))).toBe("عنصران");
});

test("the pseudo locale accents, grows and marks every message", () => {
  const shown = inLocale(PSEUDO_LOCALE)(() => messages.text("greeting", { name: "Ann" }));

  expect(shown).toBe(messages.pseudo("greeting", { name: "Ann" }));
  expect(shown).toBe("[!! Héllö, Åññ~~~~ !!]");
});

/** @hime5 plover.catalog.test.locales */
const LOCALES: { readonly [Locale in Bcp47Locale]: readonly PluralCategories[Locale][] } = {
  ja: ["other"],
  en: ["one", "other"],
  zh: ["other"],
  ko: ["other"],
  fr: ["one", "many", "other"],
  de: ["one", "other"],
  es: ["one", "many", "other"],
  pt: ["one", "many", "other"],
  it: ["one", "many", "other"],
  ru: ["one", "few", "many", "other"],
  ar: ["zero", "one", "two", "few", "many", "other"],
  he: ["one", "two", "other"],
  fa: ["one", "other"],
  ur: ["one", "other"],
};

/** @hime5 plover.catalog.test.ordinals */
const ORDINALS: { readonly [Locale in Bcp47Locale]: readonly OrdinalCategories[Locale][] } = {
  ja: ["other"],
  en: ["one", "two", "few", "other"],
  zh: ["other"],
  ko: ["other"],
  fr: ["one", "other"],
  de: ["other"],
  es: ["other"],
  pt: ["other"],
  it: ["many", "other"],
  ru: ["other"],
  ar: ["other"],
  he: ["other"],
  fa: ["other"],
  ur: ["other"],
};

const sorted = (categories: readonly string[]): readonly string[] =>
  Arr.sort(categories, Order.String);

test("the plural categories in the types are the ones Intl uses", () => {
  const runtime = (type: Intl.PluralRuleType): Readonly<Record<string, readonly string[]>> =>
    pipe(
      LOCALES,
      Rec.map((_categories, locale) => {
        const rules = new Intl.PluralRules(locale, { type });
        return sorted(rules.resolvedOptions().pluralCategories);
      }),
    );

  expect(runtime("cardinal")).toStrictEqual(pipe(LOCALES, Rec.map(sorted)));
  expect(runtime("ordinal")).toStrictEqual(pipe(ORDINALS, Rec.map(sorted)));
});

test("a catalog that leaves out a locale, a placeholder or a plural category does not type-check", () => {
  type Missing = Checked<Pair, "en", { readonly title: { readonly en: "Title" } }>;

  expectTypeOf<Missing["title"]>().toHaveProperty("ja");

  type Placeholder = Checked<
    Pair,
    "en",
    { readonly hello: { readonly en: "Hi {$name}"; readonly ja: "やあ" } }
  >;

  expectTypeOf<Placeholder["hello"]["ja"]>().toEqualTypeOf<
    Readonly<{
      "plover: give this message the placeholders of the default locale": { readonly name: Arg };
    }>
  >();

  type Plural = Checked<
    "en",
    "en",
    {
      readonly count: {
        readonly en: ReturnType<typeof pluralMessage<"n", { readonly other: "x" }>>;
      };
    }
  >;

  expectTypeOf<Plural["count"]["en"]>().toEqualTypeOf<
    Readonly<{ "plover: give this plural exactly these categories": PluralCategories["en"] }>
  >();
});

test("markup splits a message into parts that keep their tag, and x-pseudo marks each part", () => {
  const english = inLocale("en");
  const pseudo = inLocale(PSEUDO_LOCALE);

  expect(english(() => messages.rich("terms", { site: "Ann" }))).toStrictEqual([
    { text: "By reading on you accept the ", tag: Option.none() },
    { text: "terms of Ann", tag: Option.some("terms") },
    { text: ".", tag: Option.none() },
  ]);
  expect(
    pipe(
      pseudo(() => messages.rich("terms", { site: "Ann" })),
      Arr.map(({ text }) => Str.startsWith(PSEUDO_OPEN)(text)),
    ),
  ).toStrictEqual([true, true, true]);
});

test("markup in an argument stays text and does not become a part of the message", () => {
  const site = "{#terms}Ann{/terms}";

  expect(inLocale("en")(() => messages.rich("terms", { site }))).toStrictEqual([
    { text: "By reading on you accept the ", tag: Option.none() },
    { text: `terms of ${site}`, tag: Option.some("terms") },
    { text: ".", tag: Option.none() },
  ]);
});
