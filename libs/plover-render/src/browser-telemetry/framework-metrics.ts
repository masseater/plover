import type { AuditEntry } from "@r_masseater/plover-model/compliance";
import { prefetchedBefore } from "@r_masseater/plover-ui/prefetch-log";
import {
  Boolean as Bool,
  Cause,
  Clock,
  Duration,
  Effect,
  Exit,
  Layer,
  Metric,
  MutableRef,
  Stream,
} from "effect";
import { Router } from "effect/ui";

/** @hime5 plover.framework-metrics.one */
const ONE = 1;

/** @hime5 plover.framework-metrics.none */
const NONE = 0;

/** @hime5 plover.framework-metrics.commands */
const commands = Metric.counter("plover.command", {
  description: "Commands the page sent to its server, by outcome",
  incremental: true,
});

/** @hime5 plover.framework-metrics.command-time */
const commandTime = Metric.timer("plover.command.duration", {
  description: "Time from sending a command to its answer",
});

/** @hime5 plover.framework-metrics.rollbacks */
const rollbacks = Metric.counter("plover.command.rollback", {
  description: "Optimistic commands that failed, so the page rolled back its patch",
  incremental: true,
});

/** @hime5 plover.framework-metrics.retries */
const retries = Metric.counter("plover.request.retry", {
  description: "Requests the page sent again after a transient failure",
  incremental: true,
});

/** @hime5 plover.framework-metrics.list-wait */
const listWait = Metric.timer("plover.list.wait", {
  description: "Time an infinite list waited for its next page",
});

/** @hime5 plover.framework-metrics.navigations */
const navigations = Metric.counter("plover.navigation", {
  description: "Navigations to another page, by whether link intent prefetched it first",
  incremental: true,
});

/** @hime5 plover.framework-metrics.outcome */
type Outcome = Exclude<AuditEntry["outcome"], "refused"> | "interrupted";

const outcomeOf = <Value, Failure>(exit: Exit.Exit<Value, Failure>): Outcome => {
  if (Exit.isSuccess(exit)) {
    return "succeeded";
  }
  if (Cause.hasInterruptsOnly(exit.cause)) {
    return "interrupted";
  }
  if (Cause.hasFails(exit.cause)) {
    return "failed";
  }
  return "died";
};

/** @hime5 plover.framework-metrics.attributes */
type Attributes = Readonly<Record<string, string>>;

const recorded = <Input, State>(
  metric: Metric.Metric<Input, State>,
  attributes: Attributes,
  value: Input,
): Effect.Effect<void> => metric.pipe(Metric.withAttributes(attributes), Metric.update(value));

const counted = (counter: Metric.Counter<number>, attributes: Attributes): Effect.Effect<void> =>
  recorded(counter, attributes, ONE);

const isRolledBack = (outcome: Outcome): boolean => outcome === "failed" || outcome === "died";

/**
 * @hime5 plover.framework-metrics.command-call
 * @internal
 */
export interface CommandCall {
  readonly command: string;
  readonly optimistic: boolean;
}

/** @internal */
export const measuredCommand =
  ({ command, optimistic }: CommandCall) =>
  <Value, Failure>(sent: Effect.Effect<Value, Failure>): Effect.Effect<Value, Failure> =>
    Effect.gen(function* measured() {
      const started = yield* Clock.currentTimeMillis;
      return yield* sent.pipe(
        Effect.onExit((exit) =>
          Effect.gen(function* recordedCommand() {
            const ended = yield* Clock.currentTimeMillis;
            const outcome = outcomeOf(exit);
            yield* counted(commands, { "plover.command": command, "plover.outcome": outcome });
            yield* recorded(
              commandTime,
              { "plover.command": command },
              Duration.millis(ended - started),
            );
            if (optimistic && isRolledBack(outcome)) {
              yield* counted(rollbacks, { "plover.command": command });
            }
          }),
        ),
      );
    });

/** @internal */
export const retried = (count: number, method: string): Effect.Effect<void> => {
  if (count <= NONE) {
    return Effect.void;
  }
  return recorded(retries, { "http.request.method": method }, count);
};

/** @internal */
export const waitedForPage =
  (query: string) =>
  <Value, Failure>(fetched: Effect.Effect<Value, Failure>): Effect.Effect<Value, Failure> =>
    fetched.pipe(
      Effect.timed,
      Effect.tap(([waited]) => recorded(listWait, { "plover.query": query }, waited)),
      Effect.map(([, value]) => value),
    );

/** @hime5 plover.framework-metrics.hit-or-miss */
const HIT_OR_MISS = { onTrue: (): string => "hit", onFalse: (): string => "miss" };

const navigated =
  (clicked: MutableRef.MutableRef<number>) =>
  (settled: Router.Settled): Effect.Effect<void> => {
    const path = new URL(settled.location.url, globalThis.location.href).pathname;
    const hit = prefetchedBefore(path, MutableRef.get(clicked));
    return counted(navigations, { "plover.prefetch": Bool.match(hit, HIT_OR_MISS) });
  };

const isNavigation = ({ from, quiet }: Router.Settled): boolean => from !== "" && !quiet;

/**
 * @hime5 plover.framework-metrics.prefetch-hits
 * @internal
 */
export const prefetchHits: Layer.Layer<never, never, Router.Router> = Layer.effectDiscard(
  Effect.gen(function* watchedNavigations() {
    const clicked = MutableRef.make(Number.NEGATIVE_INFINITY);
    globalThis.addEventListener(
      "click",
      () => {
        MutableRef.set(clicked, performance.now());
      },
      { capture: true },
    );
    const router = yield* Router.Router;
    yield* router.settled.pipe(
      Stream.filter(isNavigation),
      Stream.runForEach(navigated(clicked)),
      Effect.forkScoped,
    );
  }),
);
