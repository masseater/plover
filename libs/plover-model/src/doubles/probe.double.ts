import { Effect, Schema } from "effect";
import { Query } from "effect/ui";

/** @hime5 plover.probe.double.secret */
export const SECRET = "the database password";

/** @hime5 plover.probe.double.rejection */
export const REJECTION = "no such thing";

/**
 * @hime5 plover.probe.double.probe-mode
 * @internal
 */
export const PROBE_MODE = { ok: "ok", fail: "fail", die: "die", slow: "slow" } as const;

/** @stability experimental */
export class Probe extends Query.Service<Probe>()("Probe", {
  args: { mode: Schema.Enum(PROBE_MODE) },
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
    if (mode === PROBE_MODE.fail) {
      return Effect.fail(REJECTION);
    }
    if (mode === PROBE_MODE.die) {
      return Effect.die(SECRET);
    }
    if (mode === PROBE_MODE.slow) {
      return Effect.never;
    }
    return Effect.succeed("ok");
  }),
);
