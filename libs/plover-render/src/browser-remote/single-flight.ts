import { REFRESH_HEADER, Refresh, jsonText } from "@r_masseater/plover-model/remote-service";
import type { Refreshed, Target } from "@r_masseater/plover-model/remote-service";
import {
  Array as Arr,
  Clock,
  Effect,
  Exit,
  MutableHashMap,
  MutableRef,
  Option,
  String as Str,
  pipe,
} from "effect";
import { HttpClientRequest } from "effect/http";

/** @hime5 plover.single-flight.keep-milliseconds */
const KEEP_MILLISECONDS = 10_000;

type Answered = (typeof Refreshed.Type)["refreshed"][number];

/**
 * @hime5 plover.single-flight.landed
 * @internal
 */
export interface Landed {
  readonly value: unknown;
  readonly refreshed: readonly Answered[];
}

/**
 * @hime5 plover.single-flight.shelf
 * @internal
 */
export interface Shelf {
  readonly answers: MutableHashMap.MutableHashMap<string, Readonly<{ body: string; at: number }>>;
  readonly landings: MutableRef.MutableRef<number>;
}

type Wanted = (typeof Refresh.Type)[number];

/** @hime5 plover.single-flight.no-landings */
const NO_LANDINGS = 0;

/** @internal */
export const emptyShelf = (): Shelf => ({
  answers: MutableHashMap.empty(),
  landings: MutableRef.make(NO_LANDINGS),
});

/** @internal */
export const slotOf = (key: string, args: string): string => `${key}
${args}`;

/** @internal */
export const taken = ({ answers }: Shelf, slot: string): Effect.Effect<Option.Option<string>> =>
  Clock.currentTimeMillis.pipe(
    Effect.map((now) => {
      const found = MutableHashMap.get(answers, slot);
      MutableHashMap.remove(answers, slot);
      return pipe(
        found,
        Option.filter(({ at }) => now - at <= KEEP_MILLISECONDS),
        Option.map(({ body }) => body),
      );
    }),
  );

const refreshedBy = <Failure>(exit: Exit.Exit<Landed, Failure>): readonly Answered[] =>
  Exit.match(exit, { onFailure: () => [], onSuccess: ({ refreshed }) => refreshed });

const clear = ({ answers, landings }: Shelf): number => {
  MutableHashMap.clear(answers);
  return MutableRef.incrementAndGet(landings);
};

/** @internal */
export const cleared = (shelf: Shelf): Effect.Effect<void> =>
  Effect.sync(() => {
    clear(shelf);
  });

const land = (
  shelf: Shelf,
  departure: number,
  refreshed: readonly Answered[],
): Effect.Effect<void> =>
  Effect.clockWith((clock) =>
    Effect.sync(() => {
      const crossed = MutableRef.get(shelf.landings) !== departure;
      clear(shelf);
      if (crossed) {
        return;
      }
      const at = clock.currentTimeMillisUnsafe();
      for (const { key, args, body } of refreshed) {
        MutableHashMap.set(shelf.answers, slotOf(key, args), { body, at });
      }
    }),
  );

/** @internal */
export const flown =
  (shelf: Shelf) =>
  <Failure>(command: Effect.Effect<Landed, Failure>): Effect.Effect<unknown, Failure> =>
    Effect.suspend(() => {
      const departure = MutableRef.get(shelf.landings);
      return command.pipe(
        Effect.onExit((exit) => land(shelf, departure, refreshedBy(exit))),
        Effect.map(({ value }) => value),
      );
    });

const wantedOf = ({ query, args }: Target): Effect.Effect<Wanted> =>
  jsonText(query.args)(args).pipe(Effect.map((text) => ({ key: query.key, args: text })));

const sameWanted = (one: Wanted, other: Wanted): boolean =>
  one.key === other.key && one.args === other.args;

/** @hime5 plover.single-flight.start-index */
const START_INDEX = 0;

/** @hime5 plover.single-flight.header-limit */
const HEADER_LIMIT = 8192;

/** @hime5 plover.single-flight.last-ascii */
const LAST_ASCII = "~";

/** @hime5 plover.single-flight.hex-radix */
const HEX_RADIX = 16;

/** @hime5 plover.single-flight.hex-digits */
const HEX_DIGITS = 4;

const asciiUnit = (unit: string): string =>
  pipe(
    Str.codePointAt(START_INDEX)(unit),
    Option.filter(() => unit > LAST_ASCII),
    Option.map((code) => `\\u${pipe(code.toString(HEX_RADIX), Str.padStart(HEX_DIGITS, "0"))}`),
    Option.getOrElse(() => unit),
  );

const headerTextOf = (json: string): Option.Option<string> =>
  Option.liftPredicate(
    pipe(Str.split(json, ""), Arr.map(asciiUnit), Arr.join("")),
    (text) => text.length <= HEADER_LIMIT,
  );

/** @internal */
export const refreshHeader = (targets: readonly Target[]): Effect.Effect<Option.Option<string>> =>
  Effect.forEach(targets, wantedOf, { concurrency: 1 }).pipe(
    Effect.map(Arr.dedupeWith(sameWanted)),
    Effect.flatMap((wanted) =>
      Arr.match(wanted, {
        onEmpty: () => Effect.succeedNone,
        onNonEmpty: (list) => jsonText(Refresh)(list).pipe(Effect.map(headerTextOf)),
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
