import { Effect, Schema, Stream } from "effect";
import { Query } from "effect/ui";

import { PiiString } from "#/data-class/index.ts";

import { ONE } from "./numbers.double.ts";
import { REJECTION, SECRET } from "./probe.double.ts";

/** @stability experimental */
export class Drip extends Query.StreamService<Drip>()("Drip", {
  args: { mode: Schema.Literals(["ok", "fail", "die", "slow", "known"]) },
  success: Schema.Finite,
  error: Schema.Union([Schema.String, Schema.Struct({ email: PiiString })]),
}) {}

/**
 * @hime5 plover.drip.double.drip-live
 * @stability experimental
 */
export const DripLive = Drip.toLayer(
  Effect.succeed(({ mode }) => {
    if (mode === "fail") {
      return Stream.fail(REJECTION);
    }
    if (mode === "known") {
      return Stream.fail({ email: SECRET });
    }
    if (mode === "die") {
      return Stream.die(SECRET);
    }
    return Stream.make(ONE);
  }),
);
