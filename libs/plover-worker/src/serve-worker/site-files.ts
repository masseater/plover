import { subprocessorsOf } from "@r_masseater/plover-model/compliance/index.ts";
import { isMultilingual } from "@r_masseater/plover-model/i18n/index.ts";
import type { AnyApp, Public } from "@r_masseater/plover-model/model/index.ts";
import { backgroundOf } from "@r_masseater/plover-theme/index.ts";
import type { Layer } from "effect";
import { Array as Arr, Effect, Option, String as Str, pipe } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";

import { apps, version } from "#/implementations/index.ts";
import { base } from "#/remotes/index.ts";

import { readyRoute } from "./readiness.ts";
import { retiredRoutes } from "./redirects.ts";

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

const pageLine =
  (app: AnyApp, { origin }: Public) =>
  (path: string): Option.Option<string> =>
    pipe(
      app.routes.parse(path),
      Option.map((route) => {
        const { title, description } = app.headOf(route);
        return `- [${title}](${origin}${path}): ${description}`;
      }),
    );

const llmsOf = (app: AnyApp, open: Public): string => {
  const home = pipe(
    app.routes.parse(base),
    Option.map((route) => `\n> ${app.headOf(route).description}\n`),
    Option.getOrElse(() => ""),
  );
  const pages = pipe(pagesOf(app), Arr.map(pageLine(app, open)), Arr.getSomes, Arr.join("\n"));
  return `# ${app.site.name}\n${home}\n## Pages\n\n${pages}\n`;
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

/** @hime5 plover.site-files.found-elsewhere */
const FOUND_ELSEWHERE = 302;

const ogFallbackRoutes = (app: AnyApp): readonly HttpRouter.Route[] =>
  pipe(
    publicOf(app),
    Option.map(({ image }) =>
      HttpRouter.route(
        "GET",
        `${base}_og/*`,
        Effect.succeed(
          HttpServerResponse.empty({
            status: FOUND_ELSEWHERE,
            headers: { ...CACHE, location: image },
          }),
        ),
      ),
    ),
    Option.toArray,
  );

const indexedRoutes = (app: AnyApp): readonly HttpRouter.Route[] =>
  pipe(
    indexedOf(app),
    Option.map((open) => [
      textFile("sitemap.xml", sitemapOf(app, open), "application/xml"),
      textFile("llms.txt", llmsOf(app, open), "text/markdown"),
    ]),
    Option.getOrElse((): readonly HttpRouter.Route[] => []),
  );

const subprocessorsRoute = (app: AnyApp): HttpRouter.Route =>
  HttpRouter.route(
    "GET",
    `${base}_subprocessors.json`,
    Effect.suspend(() =>
      HttpServerResponse.json(subprocessorsOf(app.csp ?? {}), { headers: NO_STORE }).pipe(
        Effect.orDie,
      ),
    ),
  );

const filesOf = (app: AnyApp): readonly HttpRouter.Route[] => [
  subprocessorsRoute(app),
  ...retiredRoutes(app),
  ...ogFallbackRoutes(app),
  manifestRoute(app),
  textFile("robots.txt", robotsOf(app), "text/plain"),
  ...indexedRoutes(app),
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
  readyRoute,
  ...pipe(
    Arr.head(apps),
    Option.map(filesOf),
    Option.getOrElse((): readonly HttpRouter.Route[] => []),
  ),
]);
