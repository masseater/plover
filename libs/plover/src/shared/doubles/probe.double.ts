import { Query } from "@effect/ui";
import { Effect, Schema } from "effect";

export const SECRET = "the database password";

export const REJECTION = "no such thing";

/** @msch probe-mode */
export const Mode = Schema.Literals(["ok", "fail", "die"]);

/** @stability experimental */
export class Probe extends Query.Service<Probe>()("plover/doubles/Probe", {
  args: { mode: Mode },
  success: Schema.String,
  error: Schema.String,
  staleTime: 0,
}) {}

/** @stability experimental */
export const ProbeLive = Probe.toLayer(
  Effect.succeed(({ mode }: Readonly<{ mode: typeof Mode.Type }>) => {
    if (mode === "fail") {
      return Effect.fail(REJECTION);
    }
    if (mode === "die") {
      return Effect.die(SECRET);
    }
    return Effect.succeed("ok");
  }),
);
