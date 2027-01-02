import { Effect, Schema, Stream } from "effect";
import { Command } from "effect/ui";

/** @hime5 plover.numbers.double.watched-before */
const WATCHED_BEFORE = 4;

/** @hime5 plover.numbers.double.watched-after */
const WATCHED_AFTER = 5;

/** @hime5 plover.watch.double.watched */
export const WATCHED = [WATCHED_BEFORE, WATCHED_AFTER];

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
