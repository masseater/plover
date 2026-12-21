import { Effect, Schema, Stream } from "effect";
import { Query } from "effect/ui";

import { ONE, THREE, TWO } from "./numbers.double.ts";

/** @hime5 plover.live.double.live */
export const LIVE = [ONE, TWO, THREE];

/** @stability experimental */
export class Live extends Query.StreamService<Live>()("Live", {
  success: Schema.Finite,
}) {}

/**
 * @hime5 plover.live.double.live-live
 * @stability experimental
 */
export const LiveLive = Live.toLayer(Effect.succeed(() => Stream.fromIterable(LIVE)));
