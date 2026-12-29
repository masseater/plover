import { Effect, Schema } from "effect";
import { Query } from "effect/ui";

/** @hime5 plover.probe.double.secret */
export const SECRET = "the database password";

/** @hime5 plover.probe.double.rejection */
export const REJECTION = "no such thing";

/** @stability experimental */
export class Probe extends Query.Service<Probe>()("Probe", {
  args: { mode: Schema.Literals(["ok", "fail", "die", "slow"]) },
  success: Schema.String,
  error: Schema.String,
  staleTime: 0,
}) {}

/**
 * @hime5 plover.probe.double.probe-live
 * @stability experimental
 */
export const ProbeLive = Probe.toLayer(
  Effect.succeed(({ mode }) => {
    if (mode === "fail") {
      return Effect.fail(REJECTION);
    }
    if (mode === "die") {
      return Effect.die(SECRET);
    }
    if (mode === "slow") {
      return Effect.never;
    }
    return Effect.succeed("ok");
  }),
);
