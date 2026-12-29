import type { Layer } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";

import { base } from "#/remotes/index.ts";

/** @hime5 plover.missing-assets.missing */
const MISSING = 404;

/** @hime5 plover.missing-assets.assets */
const ASSETS = "assets";

/**
 * @hime5 plover.missing-assets.missing-assets-layer
 * @internal
 */
export const missingAssetsLayer: Layer.Layer<never, never, HttpRouter.HttpRouter> = HttpRouter.add(
  "*",
  `${base}${ASSETS}/*`,
  HttpServerResponse.text("Not found", {
    status: MISSING,
    headers: { "cache-control": "no-store" },
  }),
);
