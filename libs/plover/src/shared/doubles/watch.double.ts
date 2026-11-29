import { Command } from "@effect/ui";
import { Effect, Schema, Stream } from "effect";

import { FIVE, FOUR } from "./numbers.double.ts";

export const WATCHED = [FOUR, FIVE];

/** @stability experimental */
export class Watch extends Command.Service<Watch>()("plover/doubles/Watch", {
  success: Schema.Finite,
  stream: true,
}) {}

/** @stability experimental */
export const WatchLive = Watch.toLayer(Effect.succeed(() => Stream.fromIterable(WATCHED)));
