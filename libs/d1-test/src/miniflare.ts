import { Effect, MutableRef, Option } from "effect";
import type { Miniflare } from "miniflare";
import { afterAll, beforeAll } from "vite-plus/test";

const OPEN_TIMEOUT_MS = 60_000;

type Opened<Binding> = Readonly<{ miniflare: Miniflare; ready: Effect.Effect<Binding> }>;

export type Reopenable<Binding> = Readonly<{
  current: Effect.Effect<Binding>;
  close: Effect.Effect<void>;
}>;

export type Opening<Binding> = Readonly<{
  make: () => Miniflare;
  prepare: (miniflare: Miniflare) => Effect.Effect<Binding>;
}>;

export const reopenable = <Binding>({ make, prepare }: Opening<Binding>): Reopenable<Binding> => {
  const opened = MutableRef.make(Option.none<Opened<Binding>>());
  const open = Effect.gen(function* open() {
    const found = MutableRef.get(opened);
    if (Option.isSome(found)) {
      return found.value;
    }
    const miniflare = yield* Effect.sync(make);
    const ready = yield* Effect.cached(prepare(miniflare));
    const fresh: Opened<Binding> = { miniflare, ready };
    MutableRef.set(opened, Option.some(fresh));
    return fresh;
  });
  const current = open.pipe(Effect.flatMap(({ ready }) => ready));
  const close = Effect.sync(() => MutableRef.getAndSet(opened, Option.none())).pipe(
    Effect.flatMap(
      Option.match({
        onNone: () => Effect.void,
        onSome: ({ miniflare }) => Effect.promise(() => miniflare.dispose()),
      }),
    ),
  );
  return { current, close };
};

export const heldBySuite = <Binding>({ current, close }: Reopenable<Binding>): void => {
  beforeAll(() => Effect.runPromise(current), OPEN_TIMEOUT_MS);

  afterAll(() => Effect.runPromise(close));
};
