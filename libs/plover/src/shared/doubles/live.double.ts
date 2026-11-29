import { Query } from "@effect/ui";
import { Effect, Schema, Stream } from "effect";

import { ONE, THREE, TWO } from "./numbers.double.ts";

export const LIVE = [ONE, TWO, THREE];

/** @stability experimental */
export class Live extends Query.StreamService<Live>()("plover/doubles/Live", {
  success: Schema.Finite,
}) {}

/** @stability experimental */
export const LiveLive = Live.toLayer(Effect.succeed(() => Stream.fromIterable(LIVE)));
