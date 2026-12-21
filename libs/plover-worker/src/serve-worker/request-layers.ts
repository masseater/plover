import { Layer } from "effect";
import type { HttpRouter } from "effect/http";

import { localeLayer } from "./locale-negotiation.ts";
import { principalLayer } from "./principal-layer.ts";
import { problemAnswersLayer } from "./problem-answers.ts";

/**
 * @hime5 plover.request-layers.request-layers
 * @internal
 */
export const requestLayers: Layer.Layer<never, never, HttpRouter.HttpRouter> = Layer.mergeAll(
  problemAnswersLayer,
  localeLayer,
  principalLayer,
);
