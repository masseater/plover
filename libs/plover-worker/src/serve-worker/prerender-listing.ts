import { isMultilingual } from "@r_masseater/plover-model/i18n/index.ts";
import type { AnyApp, Listing } from "@r_masseater/plover-model/model/index.ts";
import { Array as Arr, pipe } from "effect";

import { anyPublished, pageHeadersOf } from "./page-security.ts";

/** @internal */
export type Listed = Pick<AnyApp, "prerender" | "csp" | "published" | "visibility" | "i18n">;

const isRenderedPerRequest = (apps: readonly Listed[]): boolean =>
  pipe(
    apps,
    Arr.some((app) => app.visibility === "private" || isMultilingual(app.i18n)),
  );

const pathsOf = ({ prerender = [] }: Listed): readonly string[] => prerender;

const isShown = ({ visibility }: Listed): boolean => visibility !== "private";

/** @internal */
export const listingOf = (apps: readonly Listed[]): Omit<typeof Listing.Type, "graph"> => ({
  paths: pipe(apps, Arr.flatMap(pathsOf)),
  page: pageHeadersOf(apps),
  published: anyPublished(apps),
  guarded: isRenderedPerRequest(apps),
  shown: pipe(apps, Arr.some(isShown)),
});
