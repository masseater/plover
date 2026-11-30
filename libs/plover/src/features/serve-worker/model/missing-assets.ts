import type { Layer } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";

import { base } from "#/shared/remotes/index.ts";

const MISSING = 404;

const ASSETS = "assets";

/** @internal */
export const missingAssetsLayer: Layer.Layer<never, never, HttpRouter.HttpRouter> = HttpRouter.add(
  "*",
  `${base}${ASSETS}/*`,
  HttpServerResponse.text("Not found", {
    status: MISSING,
    headers: { "cache-control": "no-store" },
  }),
);
