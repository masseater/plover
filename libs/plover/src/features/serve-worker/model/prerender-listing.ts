import { Array as Arr, pipe } from "effect";

import type { AnyApp, Listing } from "#/shared/model/index.ts";

import { anyPublished, pageHeadersOf } from "./page-security.ts";

/** @internal */
export type Listed = Pick<AnyApp, "prerender" | "csp" | "published" | "visibility">;

const isPrivate = (apps: readonly Listed[]): boolean =>
  pipe(
    apps,
    Arr.some((app) => app.visibility === "private"),
  );

const pathsOf = ({ prerender = [] }: Listed): readonly string[] => prerender;

/** @internal */
export const listingOf = (apps: readonly Listed[]): typeof Listing.Type => ({
  paths: pipe(apps, Arr.flatMap(pathsOf)),
  page: pageHeadersOf(apps),
  published: anyPublished(apps),
  guarded: isPrivate(apps),
});
