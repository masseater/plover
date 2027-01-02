import { Effect, Schema, Stream } from "effect";
import { Query } from "effect/ui";

import { PiiString } from "#/data-class/index.ts";

import { PROBE_MODE, REJECTION, SECRET } from "./probe.double.ts";

/** @hime5 plover.drip.double.dripped */
const DRIPPED = 1;

/**
 * @hime5 plover.drip.double.drip-mode
 * @internal
 */
export const DRIP_MODE = { ...PROBE_MODE, known: "known" } as const;

/** @stability experimental */
export class Drip extends Query.StreamService<Drip>()("Drip", {
  args: { mode: Schema.Enum(DRIP_MODE) },
  success: Schema.Finite,
  error: Schema.Union([Schema.String, Schema.Struct({ email: PiiString })]),
}) {}

/**
 * @hime5 plover.drip.double.drip-live
 * @stability experimental
 */
export const DripLive = Drip.toLayer(
  Effect.succeed(({ mode }) => {
    if (mode === DRIP_MODE.fail) {
      return Stream.fail(REJECTION);
    }
    if (mode === DRIP_MODE.known) {
      return Stream.fail({ email: SECRET });
    }
    if (mode === DRIP_MODE.die) {
      return Stream.die(SECRET);
    }
    return Stream.make(DRIPPED);
  }),
);
