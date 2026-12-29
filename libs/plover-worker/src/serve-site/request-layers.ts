import { Layer } from "effect";
import type { HttpRouter } from "effect/http";

import { problemAnswersLayer } from "#/answer-problem/index.ts";

import { localeLayer } from "./locale-negotiation.ts";

/**
 * @hime5 plover.request-layers.request-layers
 * @internal
 */
export const requestLayers: Layer.Layer<never, never, HttpRouter.HttpRouter> = Layer.mergeAll(
  problemAnswersLayer,
  localeLayer,
);
