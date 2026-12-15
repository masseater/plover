import { expect, test } from "vite-plus/test";

import { listingOf } from "./prerender-listing.ts";

/** @hime5 plover.prerender-listing.test.video */
const VIDEO = "https://embed.example";

/** @hime5 plover.prerender-listing.test.private */
const PRIVATE = "private";

/** @hime5 plover.prerender-listing.test.one-locale */
const ONE_LOCALE = { locales: ["en"], defaultLocale: "en" } as const;

/** @hime5 plover.prerender-listing.test.no-routes */
const NO_ROUTES = { routes: { routes: {} } } as const;

/** @hime5 plover.prerender-listing.test.public */
const PUBLIC = { origin: "https://example.com", image: "/og.png", indexed: true } as const;

test("the listing names every path the apps prerender", () => {
  expect(
    listingOf([
      { ...NO_ROUTES, i18n: ONE_LOCALE, visibility: PRIVATE, prerender: ["/", "/about"] },
      { ...NO_ROUTES, i18n: ONE_LOCALE, visibility: PRIVATE, prerender: ["/app/"] },
      { ...NO_ROUTES, i18n: ONE_LOCALE, visibility: PRIVATE },
    ]).paths,
  ).toStrictEqual(["/", "/about", "/app/"]);
});

test("the listing carries the page headers built from the sources the apps declare", () => {
  const { page } = listingOf([
    {
      ...NO_ROUTES,
      i18n: ONE_LOCALE,
      visibility: PRIVATE,
      prerender: ["/"],
      csp: { frame: [VIDEO] },
    },
  ]);

  expect(page["Content-Security-Policy"]).toContain(`frame-src ${VIDEO}`);
  expect(page).not.toHaveProperty("Cross-Origin-Embedder-Policy");
});

test("the listing of apps that declare nothing carries the strict page headers", () => {
  const { page } = listingOf([
    { ...NO_ROUTES, i18n: ONE_LOCALE, visibility: PRIVATE, prerender: ["/"] },
  ]);

  expect(page["Content-Security-Policy"]).not.toContain("frame-src");
  expect(page).toHaveProperty("Cross-Origin-Embedder-Policy", "credentialless");
});

test("the listing of a published app points the prerendered pages at its speculation rules", () => {
  const { page } = listingOf([
    { ...NO_ROUTES, i18n: ONE_LOCALE, visibility: PRIVATE, prerender: ["/"], published: true },
  ]);

  expect(page).toHaveProperty("Speculation-Rules", `"/_speculation-rules"`);
});

test("the listing of a private app keeps its prerendered pages out of the static assets", () => {
  expect(
    listingOf([{ ...NO_ROUTES, i18n: ONE_LOCALE, visibility: PRIVATE, prerender: ["/"] }]).guarded,
  ).toBe(true);
});

test("a public app in several locales renders each page per request instead of as a static asset", () => {
  const i18n = { locales: ["en", "fr"], defaultLocale: "en" } as const;

  expect(listingOf([{ ...NO_ROUTES, i18n, visibility: PUBLIC, prerender: ["/"] }]).guarded).toBe(
    true,
  );
  expect(
    listingOf([{ ...NO_ROUTES, i18n: ONE_LOCALE, visibility: PUBLIC, prerender: ["/"] }]).guarded,
  ).toBe(false);
});

test("the ledger lists the route paths of public apps and the paths they retired", () => {
  const { ledger } = listingOf([
    {
      i18n: ONE_LOCALE,
      visibility: { ...PUBLIC, redirects: { "/old": "/" }, gone: ["/gone"] },
      routes: {
        routes: { Home: { path: "/" }, Post: { path: "/posts/:id" }, Lost: { path: "/*" } },
      },
    },
    { ...NO_ROUTES, i18n: ONE_LOCALE, visibility: PRIVATE },
  ]);

  expect(ledger).toStrictEqual({ routes: ["/", "/posts/:id"], retired: ["/old", "/gone"] });
});
