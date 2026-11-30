import { Array as Arr, pipe } from "effect";
import { serverPageHeaders } from "security-headers";

import type { AnyApp, Listing } from "#/shared/model/index.ts";

import { pageSourcesOf } from "./page-security.ts";

type Listed = Pick<AnyApp, "prerender" | "csp">;

const pathsOf = ({ prerender = [] }: Listed): readonly string[] => prerender;

/** @internal */
export const listingOf = (
  apps: readonly Pick<AnyApp, "prerender" | "csp">[],
): typeof Listing.Type => ({
  paths: pipe(apps, Arr.flatMap(pathsOf)),
  page: serverPageHeaders(pageSourcesOf(apps)),
});
