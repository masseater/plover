import { Array as Arr, Option, Record as Rec, pipe } from "effect";

import { isMultilingual } from "#/i18n/index.ts";
import type { AnyApp, Listing, Public } from "#/model/index.ts";

import { anyPublished, pageHeadersOf } from "./page-security.ts";

/**
 * @hime5 plover.prerender-listing.listed
 * @internal
 */
export type Listed = Pick<AnyApp, "prerender" | "csp" | "published" | "visibility" | "i18n"> &
  Readonly<{ routes: Readonly<{ routes: Readonly<Record<string, Readonly<{ path: string }>>> }> }>;

const isRenderedPerRequest = (apps: readonly Listed[]): boolean =>
  pipe(
    apps,
    Arr.some((app) => app.visibility === "private" || isMultilingual(app.i18n)),
  );

const pathsOf = ({ prerender = [] }: Listed): readonly string[] => prerender;

/** @hime5 plover.prerender-listing.catch-all */
const CATCH_ALL = "/*";

const publicOf = ({ visibility }: Listed): Option.Option<Public> =>
  Option.liftPredicate(visibility, (shown): shown is Public => shown !== "private");

const routesOf = (app: Listed): readonly string[] =>
  pipe(
    publicOf(app),
    Option.map(() =>
      pipe(
        Rec.values(app.routes.routes),
        Arr.map(({ path }) => path),
        Arr.filter((path) => path !== CATCH_ALL),
      ),
    ),
    Option.getOrElse((): readonly string[] => []),
  );

const retiredOf = (app: Listed): readonly string[] =>
  pipe(
    publicOf(app),
    Option.map(({ redirects = {}, gone = [] }) => [...Rec.keys(redirects), ...gone]),
    Option.getOrElse((): readonly string[] => []),
  );

/** @internal */
export const listingOf = (apps: readonly Listed[]): Omit<typeof Listing.Type, "graph"> => ({
  paths: pipe(apps, Arr.flatMap(pathsOf)),
  page: pageHeadersOf(apps),
  published: anyPublished(apps),
  guarded: isRenderedPerRequest(apps),
  ledger: {
    routes: pipe(apps, Arr.flatMap(routesOf), Arr.dedupe),
    retired: pipe(apps, Arr.flatMap(retiredOf), Arr.dedupe),
  },
});
