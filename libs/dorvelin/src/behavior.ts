import { Effect, Queue, Stream, pipe } from "effect";
import type { Schema, Scope } from "effect";
import { Mount } from "effect/ui";
import type { Command } from "effect/ui";

/** @internal */
export interface Attached<Args, Told> {
  readonly node: HTMLElement;
  readonly signal: AbortSignal;
  readonly latest: () => Args;
  readonly tell: (told: Told) => void;
  readonly whenChanged: (listener: (args: Args) => void) => void;
  readonly after: (millis: number, act: () => void) => () => void;
  readonly run: (act: Effect.Effect<void>) => void;
}

/**
 * @hime5 dorvelin.behaviors.behavior-args
 * @internal
 */
export type BehaviorArgs = Readonly<Record<string, Schema.Top>>;

const stopper: Effect.Effect<AbortSignal, never, Scope.Scope> = pipe(
  Effect.acquireRelease(
    Effect.sync(() => new AbortController()),
    (controller) =>
      Effect.sync(() => {
        controller.abort();
      }),
  ),
  Effect.map(({ signal }) => signal),
);

/** @hime5 dorvelin.behaviors.waiting */
type Waiting = (millis: number, act: () => void) => () => void;

const waiter = (signal: AbortSignal): Effect.Effect<Waiting> =>
  pipe(
    Effect.context(),
    Effect.map((context) => {
      const fork = Effect.runForkWith(context);
      return (millis, act) => {
        const acting = pipe(Effect.sleep(millis), Effect.andThen(Effect.sync(act)));
        const fiber = fork(acting, { signal });
        return () => {
          fiber.interruptUnsafe();
        };
      };
    }),
  );

/** @hime5 dorvelin.behaviors.runner */
const runner = pipe(
  Effect.context(),
  Effect.map((context) => {
    const runEffect = Effect.runSyncWith(context);
    return (act: Effect.Effect<void>): void => {
      runEffect(act);
    };
  }),
);

const attaching = Effect.fnUntraced(function* attaching<Args, Told>(
  attach: (attached: Attached<Args, Told>) => Effect.Effect<void>,
  {
    node,
    first,
    changes,
  }: Readonly<{
    node: HTMLElement;
    first: Args;
    changes: Stream.Stream<Args>;
  }>,
  tell: (told: Told) => void,
): Effect.fn.Return<void, never, Scope.Scope> {
  const state = { args: first };
  const listeners = new Set<(given: Args) => void>();
  const signal = yield* stopper;
  const after = yield* waiter(signal);
  const latest = (): Args => state.args;
  const whenChanged = (listener: (args: Args) => void): void => {
    listeners.add(listener);
  };
  const run = yield* runner;
  yield* attach({ node, signal, latest, tell, whenChanged, after, run });
  const change = (next: Args): void => {
    state.args = next;
    for (const listener of listeners) {
      listener(next);
    }
  };
  yield* pipe(
    changes,
    Stream.runForEach((next) =>
      Effect.sync(() => {
        change(next);
      }),
    ),
  );
});

/** @internal */
export const behavior =
  <Told>() =>
  <const In extends BehaviorArgs>(
    name: string,
    args: In,
    attach: (attached: Attached<Command.ArgsOf<In>, Told>) => Effect.Effect<void>,
  ): Mount.Factory<Command.ArgsOf<In>, Told, HTMLElement> =>
    Mount.makeStream(name, { args }, (node: HTMLElement, first, changes) =>
      Stream.callback<Told>((queue) =>
        attaching(attach, { node, first, changes }, (told) => {
          Queue.offerUnsafe(queue, told);
        }),
      ),
    );
