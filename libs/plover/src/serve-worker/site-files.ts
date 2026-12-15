import type { Layer } from "effect";
import { Array as Arr, Effect, Option, String as Str, pipe } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";

import { isMultilingual } from "#/i18n/index.ts";
import { apps, version } from "#/implementations/index.ts";
import type { AnyApp, Public } from "#/model/index.ts";
import { base } from "#/remotes/index.ts";
import { backgroundOf } from "#/theme/index.ts";

/** @hime5 plover.site-files.cache */
const CACHE = { "cache-control": "public, max-age=300" };

/** @hime5 plover.site-files.no-store */
const NO_STORE = { "cache-control": "no-store" };

/** @hime5 plover.site-files.small-icon */
const SMALL_ICON = 192;

/** @hime5 plover.site-files.large-icon */
const LARGE_ICON = 512;

const pngIcon = (size: number): Readonly<Record<string, string>> => ({
  src: `${base}icon-${size.toString()}.png`,
  sizes: `${size.toString()}x${size.toString()}`,
  type: "image/png",
});

const manifestOf = ({ site, theme, i18n }: AnyApp): Readonly<Record<string, unknown>> => ({
  name: site.name,
  short_name: site.name,
  lang: i18n.defaultLocale,
  start_url: base,
  scope: base,
  display: "standalone",
  theme_color: backgroundOf(theme),
  background_color: backgroundOf(theme),
  icons: [
    { src: `${base}icon.svg`, sizes: "any", type: "image/svg+xml" },
    pngIcon(SMALL_ICON),
    pngIcon(LARGE_ICON),
  ],
});

const publicOf = ({ visibility }: AnyApp): Option.Option<Public> =>
  Option.liftPredicate(visibility, (shown): shown is Public => shown !== "private");

const indexedOf = (app: AnyApp): Option.Option<Public> =>
  pipe(
    publicOf(app),
    Option.filter(({ indexed }) => indexed),
  );

/** @hime5 plover.site-files.disallow */
const DISALLOW = "User-agent: *\nDisallow: /\n";

const robotsOf = (app: AnyApp): string =>
  Option.match(indexedOf(app), {
    onNone: () => DISALLOW,
    onSome: ({ origin }) => `User-agent: *\nAllow: /\n\nSitemap: ${origin}${base}sitemap.xml\n`,
  });

const escaped = (text: string): string =>
  pipe(
    text,
    Str.replaceAll("&", "&amp;"),
    Str.replaceAll("<", "&lt;"),
    Str.replaceAll(">", "&gt;"),
  );

const pagesOf = ({ prerender = [] }: AnyApp): readonly string[] =>
  pipe([base, ...prerender], Arr.dedupe);

const alternatesOf = ({ i18n }: AnyApp, url: string): string => {
  if (!isMultilingual(i18n)) {
    return "";
  }
  return pipe(
    i18n.locales,
    Arr.map(
      (locale) =>
        `<xhtml:link rel="alternate" hreflang="${locale}" href="${escaped(`${url}?lang=${locale}`)}"/>`,
    ),
    Arr.join(""),
  );
};

const sitemapOf = (app: AnyApp, { origin }: Public): string => {
  const urls = pipe(
    pagesOf(app),
    Arr.map((path) => {
      const url = `${origin}${path}`;
      return `<url><loc>${escaped(url)}</loc>${alternatesOf(app, url)}</url>`;
    }),
    Arr.join(""),
  );
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${urls}</urlset>`;
};

const textFile = (path: string, body: string, contentType: string): HttpRouter.Route =>
  HttpRouter.route(
    "GET",
    `${base}${path}`,
    Effect.succeed(HttpServerResponse.text(body, { contentType, headers: CACHE })),
  );

const manifestRoute = (app: AnyApp): HttpRouter.Route =>
  HttpRouter.route(
    "GET",
    `${base}manifest.webmanifest`,
    HttpServerResponse.json(manifestOf(app), {
      contentType: "application/manifest+json",
      headers: CACHE,
    }).pipe(Effect.orDie),
  );

const sitemapRoutes = (app: AnyApp): readonly HttpRouter.Route[] =>
  pipe(
    indexedOf(app),
    Option.map((open) => textFile("sitemap.xml", sitemapOf(app, open), "application/xml")),
    Option.toArray,
  );

const filesOf = (app: AnyApp): readonly HttpRouter.Route[] => [
  manifestRoute(app),
  textFile("robots.txt", robotsOf(app), "text/plain"),
  ...sitemapRoutes(app),
];

/** @hime5 plover.site-files.health */
const health = HttpRouter.route(
  "GET",
  `${base}_health`,
  HttpServerResponse.json({ status: "ok", version }, { headers: NO_STORE }).pipe(Effect.orDie),
);

/**
 * @hime5 plover.site-files.site-files-layer
 * @internal
 */
export const siteFilesLayer: Layer.Layer<never, never, HttpRouter.HttpRouter> = HttpRouter.addAll([
  health,
  ...pipe(
    Arr.head(apps),
    Option.map(filesOf),
    Option.getOrElse((): readonly HttpRouter.Route[] => []),
  ),
]);
