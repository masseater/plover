import { Effect, Schema, Stream } from "effect";
import { Query } from "effect/ui";

import { ONE } from "./numbers.double.ts";
import { Mode, REJECTION, SECRET } from "./probe.double.ts";

/** @stability experimental */
export class Drip extends Query.StreamService<Drip>()("Drip", {
  args: { mode: Mode },
  success: Schema.Finite,
  error: Schema.String,
}) {}

/**
 * @hime5 plover.drip.double.drip-live
 * @stability experimental
 */
export const DripLive = Drip.toLayer(
  Effect.succeed(({ mode }: Readonly<{ mode: typeof Mode.Type }>) => {
    if (mode === "fail") {
      return Stream.fail(REJECTION);
    }
    if (mode === "die") {
      return Stream.die(SECRET);
    }
    return Stream.make(ONE);
  }),
);
