import { REFRESH_HEADER, Refresh } from "@r_masseater/plover-model/refresh.ts";
import type { Refreshed, Target } from "@r_masseater/plover-model/refresh.ts";
import { jsonText } from "@r_masseater/plover-model/remote.ts";
import { Array as Arr, Clock, Effect, MutableHashMap, Option, pipe } from "effect";
import { HttpClientRequest } from "effect/http";

/** @hime5 plover.single-flight.keep-milliseconds */
const KEEP_MILLISECONDS = 10_000;

/**
 * @hime5 plover.single-flight.shelf
 * @internal
 */
export type Shelf = MutableHashMap.MutableHashMap<string, Readonly<{ body: string; at: number }>>;

type Wanted = (typeof Refresh.Type)[number];

type Answered = (typeof Refreshed.Type)["refreshed"][number];

/** @internal */
export const slotOf = (key: string, args: string): string => `${key}\n${args}`;

/** @internal */
export const taken = (shelf: Shelf, slot: string): Effect.Effect<Option.Option<string>> =>
  Clock.currentTimeMillis.pipe(
    Effect.map((now) => {
      const found = MutableHashMap.get(shelf, slot);
      MutableHashMap.remove(shelf, slot);
      return pipe(
        found,
        Option.filter(({ at }) => now - at <= KEEP_MILLISECONDS),
        Option.map(({ body }) => body),
      );
    }),
  );

const kept =
  (shelf: Shelf, at: number) =>
  ({ key, args, body }: Answered): Effect.Effect<void> =>
    Effect.sync(() => {
      MutableHashMap.set(shelf, slotOf(key, args), { body, at });
    });

/** @internal */
export const shelved =
  (shelf: Shelf) =>
  (refreshed: (typeof Refreshed.Type)["refreshed"]): Effect.Effect<void> =>
    Clock.currentTimeMillis.pipe(
      Effect.flatMap((at) =>
        pipe(refreshed, Effect.forEach(kept(shelf, at), { concurrency: 1, discard: true })),
      ),
    );

const wantedOf = ({ query, args }: Target): Effect.Effect<Wanted> =>
  jsonText(query.args)(args).pipe(Effect.map((text) => ({ key: query.key, args: text })));

const sameWanted = (one: Wanted, other: Wanted): boolean =>
  one.key === other.key && one.args === other.args;

/** @internal */
export const refreshHeader = (targets: readonly Target[]): Effect.Effect<Option.Option<string>> =>
  Effect.forEach(targets, wantedOf, { concurrency: 1 }).pipe(
    Effect.map(Arr.dedupeWith(sameWanted)),
    Effect.flatMap((wanted) =>
      Arr.match(wanted, {
        onEmpty: () => Effect.succeedNone,
        onNonEmpty: (list) => jsonText(Refresh)(list).pipe(Effect.asSome),
      }),
    ),
  );

/** @internal */
export const withRefresh =
  (header: Option.Option<string>) =>
  (request: HttpClientRequest.HttpClientRequest): HttpClientRequest.HttpClientRequest =>
    Option.match(header, {
      onNone: () => request,
      onSome: (text) => HttpClientRequest.setHeader(request, REFRESH_HEADER, text),
    });
