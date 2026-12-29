import { verbatim } from "@r_masseater/plover-model/i18n";
import { Array as Arr, Schema, String as Str, pipe } from "effect";
import { Route } from "effect/ui";
import { expect, test } from "vite-plus/test";

import { llmsOf, sitemapOf } from "./site-listing.ts";

/** @hime5 plover.site-listing.test.base */
const BASE = "/bench/";

/** @hime5 plover.site-listing.test.shown */
const SHOWN = { origin: "https://example.com" } as const;

/** @hime5 plover.site-listing.test.one-locale */
const ONE_LOCALE = { locales: ["en"], defaultLocale: "en" } as const;

/** @hime5 plover.site-listing.test.served */
const Served = Route.union({
  Board: Route.make("/"),
  Task: Route.make("/tasks/:task", { params: { task: Schema.String } }),
  Lost: Route.make("/*"),
});

const titled = (): {
  readonly title: ReturnType<typeof verbatim>;
  readonly description: ReturnType<typeof verbatim>;
} => ({
  title: verbatim("Buy"),
  description: verbatim("Things to buy"),
});

const locationsIn = (xml: string): readonly string[] =>
  pipe(
    Str.split(xml, "<loc>"),
    Arr.tailNonEmpty,
    Arr.map((rest) => pipe(rest, Str.split("</loc>"), Arr.headNonEmpty)),
  );

test("the sitemap of an app under a path names each page under that path, once", () => {
  const app = { i18n: ONE_LOCALE, prerender: ["/", "/tasks/one"] };

  expect(locationsIn(sitemapOf(BASE)(app, SHOWN))).toStrictEqual([
    "https://example.com/bench/",
    "https://example.com/bench/tasks/one",
  ]);
  expect(locationsIn(sitemapOf("/")(app, SHOWN))).toStrictEqual([
    "https://example.com/",
    "https://example.com/tasks/one",
  ]);
});

test("the addresses in the sitemap and llms.txt are encoded", () => {
  const app = {
    i18n: ONE_LOCALE,
    site: { name: "Bench" },
    routes: Served,
    headOf: titled,
    prerender: ["/tasks/買 う"],
  };
  const address = "https://example.com/tasks/%E8%B2%B7%20%E3%81%86";

  expect(locationsIn(sitemapOf("/")(app, SHOWN))).toContain(address);
  expect(llmsOf("/")(app, SHOWN)).toContain(`- [Buy](${address}): Things to buy`);
});

test("the sitemap of an app that prerenders nothing still names its first page", () => {
  expect(locationsIn(sitemapOf(BASE)({ i18n: ONE_LOCALE }, SHOWN))).toStrictEqual([
    "https://example.com/bench/",
  ]);
});

test("the alternates of a page in several locales are under the path of the app", () => {
  const i18n = { locales: ["en", "de"], defaultLocale: "en" } as const;

  expect(sitemapOf(BASE)({ i18n, prerender: ["/tasks/one"] }, SHOWN)).toContain(
    'hreflang="de" href="https://example.com/bench/tasks/one?lang=de"',
  );
});

test("llms.txt describes each page of an app under a path by the head of its route", () => {
  const text = llmsOf(BASE)(
    {
      site: { name: "Bench" },
      routes: Served,
      headOf: ({ _tag }) => ({ title: verbatim(_tag), description: verbatim(`About ${_tag}`) }),
      prerender: ["/", "/tasks/one"],
    },
    SHOWN,
  );

  expect(text).toBe(
    Arr.join(
      [
        "# Bench",
        "",
        "> About Board",
        "",
        "## Pages",
        "",
        "- [Board](https://example.com/bench/): About Board",
        "- [Task](https://example.com/bench/tasks/one): About Task",
        "",
      ],
      "\n",
    ),
  );
});
