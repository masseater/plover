import { Effect, Schema, Stream } from "effect";
import { Command } from "effect/ui";

import { FIVE, FOUR } from "./numbers.double.ts";

/** @hime5 plover.watch.double.watched */
export const WATCHED = [FOUR, FIVE];

/** @stability experimental */
export class Watch extends Command.Service<Watch>()("Watch", {
  success: Schema.Finite,
  stream: true,
}) {}

/**
 * @hime5 plover.watch.double.watch-live
 * @stability experimental
 */
export const WatchLive = Watch.toLayer(Effect.succeed(() => Stream.fromIterable(WATCHED)));
