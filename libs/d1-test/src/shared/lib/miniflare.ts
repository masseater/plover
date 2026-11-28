import { Effect, MutableRef, Option } from "effect";
import type { Miniflare } from "miniflare";

type Opened = Readonly<{ miniflare: Miniflare; ready: Effect.Effect<void> }>;

export type Reopenable = Readonly<{
  current: Effect.Effect<Miniflare>;
  close: Effect.Effect<void>;
}>;

export type Opening = Readonly<{
  make: () => Miniflare;
  prepare: (miniflare: Miniflare) => Effect.Effect<void>;
}>;

export const reopenable = ({ make, prepare }: Opening): Reopenable => {
  const opened = MutableRef.make(Option.none<Opened>());
  const open = Effect.gen(function* open() {
    const found = MutableRef.get(opened);
    if (Option.isSome(found)) {
      return found.value;
    }
    const miniflare = yield* Effect.sync(make);
    const ready = yield* Effect.cached(prepare(miniflare));
    const fresh: Opened = { miniflare, ready };
    MutableRef.set(opened, Option.some(fresh));
    return fresh;
  });
  const current = open.pipe(Effect.flatMap(({ miniflare, ready }) => Effect.as(ready, miniflare)));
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
