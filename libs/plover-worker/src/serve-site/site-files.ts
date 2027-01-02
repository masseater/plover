import type { App, Public } from "@r_masseater/plover-model/app-definition";
import { subprocessorsOf } from "@r_masseater/plover-model/compliance";
import { backgroundOf } from "@r_masseater/plover-theme/define-theme";
import type { Layer } from "effect";
import { Array as Arr, Effect, Option, pipe } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";

import { readyRoute } from "#/check-readiness/index.ts";
import { apps, version } from "#/implementations/index.ts";
import { base } from "#/remotes/index.ts";

import { retiredRoutes } from "./redirects.ts";
import { llmsOf, sitemapOf } from "./site-listing.ts";

/** @hime5 plover.site-files.cache */
const CACHE = { "cache-control": "public, max-age=300" };

/** @hime5 plover.site-files.no-store */
const NO_STORE = { "cache-control": "no-store" };

/** @hime5 plover.site-files.small-icon */
const SMALL_ICON = 192;

/** @hime5 plover.site-files.large-icon */
const LARGE_ICON = 512;

/** @hime5 plover.site-files.icon */
type Icon = Readonly<{ src: string; sizes: string; type: string }>;

/** @hime5 plover.site-files.manifest */
interface Manifest {
  readonly name: string;
  readonly short_name: string;
  readonly lang: string;
  readonly start_url: string;
  readonly scope: string;
  readonly display: "standalone";
  readonly theme_color: string;
  readonly background_color: string;
  readonly icons: readonly Icon[];
}

const pngIcon = (size: number): Icon => ({
  src: `${base}icon-${size.toString()}.png`,
  sizes: `${size.toString()}x${size.toString()}`,
  type: "image/png",
});

const manifestOf = ({ site, theme, i18n }: App): Manifest => ({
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

const publicOf = ({ visibility }: App): Option.Option<Public> =>
  Option.liftPredicate(visibility, (shown): shown is Public => shown !== "owner");

const indexedOf = (app: App): Option.Option<Public> =>
  pipe(
    publicOf(app),
    Option.filter(({ indexed }) => indexed),
  );

/** @hime5 plover.site-files.disallow */
const DISALLOW = "User-agent: *\nDisallow: /\n";

const robotsOf = (app: App): string =>
  Option.match(indexedOf(app), {
    onNone: () => DISALLOW,
    onSome: ({ origin }) => `User-agent: *\nAllow: /\n\nSitemap: ${origin}${base}sitemap.xml\n`,
  });

const textFile = (path: string, body: string, contentType: string): HttpRouter.Route =>
  HttpRouter.route(
    "GET",
    `${base}${path}`,
    Effect.succeed(HttpServerResponse.text(body, { contentType, headers: CACHE })),
  );

const manifestRoute = (app: App): HttpRouter.Route =>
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

const ogFallbackRoutes = (app: App): readonly HttpRouter.Route[] =>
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

const indexedRoutes = (app: App): readonly HttpRouter.Route[] =>
  pipe(
    indexedOf(app),
    Option.map((open) => [
      textFile("sitemap.xml", sitemapOf(base)(app, open), "application/xml"),
      textFile("llms.txt", llmsOf(base)(app, open), "text/markdown"),
    ]),
    Option.getOrElse((): readonly HttpRouter.Route[] => []),
  );

const subprocessorsRoute = (app: App): HttpRouter.Route =>
  HttpRouter.route(
    "GET",
    `${base}_subprocessors.json`,
    Effect.suspend(() =>
      HttpServerResponse.json(subprocessorsOf(app.csp ?? {}), { headers: NO_STORE }).pipe(
        Effect.orDie,
      ),
    ),
  );

const filesOf = (app: App): readonly HttpRouter.Route[] => [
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
