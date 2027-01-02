import { Array as Arr, Effect, Schema, Stream } from "effect";
import { Query } from "effect/ui";

/** @hime5 plover.live.double.earliest-value */
const EARLIEST_VALUE = 1;

/** @hime5 plover.live.double.latest-value */
const LATEST_VALUE = 3;

/** @hime5 plover.live.double.live */
export const LIVE = Arr.range(EARLIEST_VALUE, LATEST_VALUE);

/** @stability experimental */
export class Live extends Query.StreamService<Live>()("Live", {
  success: Schema.Finite,
}) {}

/**
 * @hime5 plover.live.double.live-live
 * @stability experimental
 */
export const LiveLive = Live.toLayer(Effect.succeed(() => Stream.fromIterable(LIVE)));
