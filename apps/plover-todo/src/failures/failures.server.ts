import { Duration, Effect, Ref, Stream } from "effect";
import { HttpClientError, HttpClientRequest } from "effect/http";

import { Collapse } from "./collapse.ts";
import { Explode } from "./explode.ts";
import { FailureMessage } from "./failure-message.ts";
import { Footing } from "./footing.ts";
import { Fragile } from "./fragile.ts";
import { Linger } from "./linger.ts";
import { Ping } from "./ping.ts";
import { Ticks } from "./ticks.ts";

/** @hime5 plover-todo.failures.server.upstream */
const UPSTREAM = "https://upstream.invalid/todos";

/** @hime5 plover-todo.failures.server.first-tick */
const FIRST_TICK = 1;

/** @hime5 plover-todo.failures.server.second-tick */
const SECOND_TICK = 2;

/** @hime5 plover-todo.failures.server.no-runs */
const NO_RUNS = 0;

/** @hime5 plover-todo.failures.server.one-run */
const ONE_RUN = 1;

const collapseDefect = (): Effect.Effect<never> =>
  Effect.die(new Error("the collapse command died"));

const lostUpstream = (): HttpClientError.HttpClientError => {
  const request = HttpClientRequest.get(UPSTREAM);
  const reason = new HttpClientError.TransportError({ request, description: "upstream lost" });
  return new HttpClientError.HttpClientError({ reason });
};

/**
 * @hime5 plover-todo.failures.server.explode-live
 * @stability experimental
 */
export const ExplodeLive = Explode.toLayer(
  Effect.succeed((): Effect.Effect<typeof FailureMessage.Type> =>
    Effect.die(new Error("the todos could not be synced", { cause: lostUpstream() })),
  ),
);

/**
 * @hime5 plover-todo.failures.server.collapse-live
 * @stability experimental
 */
export const CollapseLive = Collapse.toLayer(
  Effect.gen(function* build() {
    const footing = yield* Footing;
    return (): Effect.Effect<typeof FailureMessage.Type> =>
      footing.collapse.pipe(Effect.andThen(collapseDefect));
  }),
);

/**
 * @hime5 plover-todo.failures.server.linger-live
 * @stability experimental
 */
export const LingerLive = Linger.toLayer(
  Ref.make(NO_RUNS).pipe(
    Effect.map(
      (runs) =>
        ({ millis }: Readonly<{ millis: number }>): Effect.Effect<number> =>
          Ref.updateAndGet(runs, (count) => count + ONE_RUN).pipe(
            Effect.tap(() => Effect.sleep(Duration.millis(millis))),
          ),
    ),
  ),
);

/**
 * @hime5 plover-todo.failures.server.fragile-live
 * @stability experimental
 */
export const FragileLive = Fragile.toLayer(
  Effect.gen(function* build() {
    const footing = yield* Footing;
    return (): Effect.Effect<string> =>
      footing.collapsed.pipe(
        Effect.flatMap((collapsed) => {
          if (collapsed) {
            return Effect.die(new Error("the fragile query died"));
          }
          return Effect.succeed("standing");
        }),
      );
  }),
);

/**
 * @hime5 plover-todo.failures.server.ping-live
 * @stability experimental
 */
export const PingLive = Ping.toLayer(
  Effect.succeed((): Effect.Effect<typeof FailureMessage.Type> =>
    Effect.succeed(FailureMessage.Answered()),
  ),
);

/**
 * @hime5 plover-todo.failures.server.ticks-live
 * @stability experimental
 */
export const TicksLive = Ticks.toLayer(
  Effect.succeed((): Stream.Stream<number> =>
    Stream.concat(
      Stream.make(FIRST_TICK, SECOND_TICK),
      Stream.suspend(() => Stream.die(new Error("the ticks stopped"))),
    ),
  ),
);
