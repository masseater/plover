import { Array as Arr, pipe } from "effect";

import { isMultilingual } from "#/i18n/index.ts";
import type { AnyApp, Listing } from "#/model/index.ts";

import { anyPublished, pageHeadersOf } from "./page-security.ts";

/** @internal */
export type Listed = Pick<AnyApp, "prerender" | "csp" | "published" | "visibility" | "i18n">;

const isRenderedPerRequest = (apps: readonly Listed[]): boolean =>
  pipe(
    apps,
    Arr.some((app) => app.visibility === "private" || isMultilingual(app.i18n)),
  );

const pathsOf = ({ prerender = [] }: Listed): readonly string[] => prerender;

/** @internal */
export const listingOf = (apps: readonly Listed[]): typeof Listing.Type => ({
  paths: pipe(apps, Arr.flatMap(pathsOf)),
  page: pageHeadersOf(apps),
  published: anyPublished(apps),
  guarded: isRenderedPerRequest(apps),
});
