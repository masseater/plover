import { Add } from "@r_masseater/plover-model/doubles";
import { Refresh, targetsOf } from "@r_masseater/plover-model/remote-service";
import { Array as Arr, Effect, MutableRef, Option, Schema, String as Str, pipe } from "effect";
import { array, assert, asyncProperty, record, boolean, scheduler } from "fast-check";
import type { Scheduler } from "fast-check";
import { expect, test } from "vite-plus/test";

import { emptyShelf, flown, refreshHeader, slotOf, taken } from "./single-flight.ts";
import type { Shelf } from "./single-flight.ts";

/** @hime5 plover.single-flight.test.list */
const LIST = { key: "List", args: "{}" };

/** @hime5 plover.single-flight.test.fewest */
const FEWEST = 2;

/** @hime5 plover.single-flight.test.most */
const MOST = 4;

/** @hime5 plover.single-flight.test.no-fetches */
const NO_FETCHES = 0;

/** @hime5 plover.single-flight.test.written */
const Written = Schema.Finite.pipe(Schema.Array, Schema.fromJsonString);

/** @hime5 plover.single-flight.test.kind */
type Kind = Readonly<{ carries: boolean; fails: boolean }>;

/** @hime5 plover.single-flight.test.world */
type World = Readonly<{
  sched: Scheduler;
  shelf: Shelf;
  server: MutableRef.MutableRef<readonly number[]>;
  shown: MutableRef.MutableRef<readonly number[]>;
  fetches: MutableRef.MutableRef<number>;
}>;

const later = ({ sched }: World): Effect.Effect<void> =>
  Effect.promise(() => sched.schedule(Promise.resolve())).pipe(Effect.asVoid);

const read = ({ server }: World): Effect.Effect<string> =>
  Effect.suspend(() => server.pipe(MutableRef.get, Schema.encodeEffect(Written))).pipe(
    Effect.orDie,
  );

const command = (
  world: World,
  { carries, fails }: Kind,
  nth: number,
): Effect.Effect<unknown, string> =>
  Effect.gen(function* run() {
    yield* later(world);
    MutableRef.update(world.server, Arr.append(nth));
    yield* later(world);
    const body = yield* read(world);
    yield* later(world);
    if (fails) {
      return yield* Effect.fail("lost");
    }
    return {
      value: nth,
      refreshed: pipe(
        [{ ...LIST, body }],
        Arr.filter(() => carries),
      ),
    };
  }).pipe(flown(world.shelf));

const fetched = (world: World): Effect.Effect<string> =>
  later(world).pipe(
    Effect.andThen(read(world)),
    Effect.tap(() => later(world)),
  );

const refetched = (world: World): Effect.Effect<void> =>
  Effect.gen(function* refetch() {
    const fetch = MutableRef.incrementAndGet(world.fetches);
    const shelved = yield* taken(world.shelf, slotOf(LIST.key, LIST.args));
    const body = yield* Option.match(shelved, {
      onNone: () => fetched(world),
      onSome: (kept) => Effect.succeed(kept),
    });
    const list = yield* Schema.decodeEffect(Written)(body).pipe(Effect.orDie);
    if (MutableRef.get(world.fetches) === fetch) {
      MutableRef.set(world.shown, list);
    }
  });

const refetchedWhen = (world: World, due: boolean): Effect.Effect<void> => {
  if (due) {
    return refetched(world);
  }
  return Effect.void;
};

const crossing = (sched: Scheduler, commands: readonly Kind[], open: boolean): Promise<void> => {
  const world: World = {
    sched,
    shelf: emptyShelf(),
    server: MutableRef.make<readonly number[]>([]),
    shown: MutableRef.make<readonly number[]>([]),
    fetches: MutableRef.make(NO_FETCHES),
  };
  const run = (kind: Kind, nth: number): Effect.Effect<void> =>
    later(world).pipe(
      Effect.andThen(command(world, kind, nth)),
      Effect.exit,
      Effect.andThen(refetchedWhen(world, open)),
    );
  const runs = Effect.forEach(commands, run, { concurrency: "unbounded", discard: true });
  const visited = runs.pipe(Effect.andThen(refetchedWhen(world, !open)), Effect.runPromise);
  return Effect.gen(function* crossed() {
    yield* Effect.promise(() => sched.waitFor(visited));

    expect(MutableRef.get(world.shown)).toStrictEqual(MutableRef.get(world.server));
  }).pipe(Effect.runPromise);
};

/** @hime5 plover.single-flight.test.kinds */
const kinds = record({ carries: boolean(), fails: boolean() });

/** @hime5 plover.single-flight.test.crowds */
const crowds = array(kinds, { minLength: FEWEST, maxLength: MOST });

test("a list that is open while commands cross, or opened after them, shows every command's write, however the commands ended", () =>
  assert(asyncProperty(scheduler(), crowds, boolean(), crossing)));

const headerFor = (title: string): Effect.Effect<Option.Option<string>> =>
  refreshHeader(targetsOf(Add, { title }));

/** @hime5 plover.single-flight.test.not-ascii */
const NOT_ASCII = /[^ -~]/u;

test("a command about Japanese text or emoji names its lists in a header the browser can send", () =>
  Effect.gen(function* named() {
    const header = yield* headerFor("買い物🎉").pipe(Effect.flatMap(Effect.fromOption));
    const wanted = yield* Schema.decodeEffect(Schema.fromJsonString(Refresh))(header);

    expect(header).not.toMatch(NOT_ASCII);
    expect(wanted).toContainEqual({ key: "Catalog", args: '{"shelf":"買い物🎉"}' });
  }).pipe(Effect.runPromise));

/** @hime5 plover.single-flight.test.too-long */
const TOO_LONG = 10_000;

test("a command whose lists do not fit in a header is sent without them", () =>
  Effect.gen(function* long() {
    const header = yield* headerFor(Str.repeat(TOO_LONG)("a"));

    expect(Option.isNone(header)).toBe(true);
  }).pipe(Effect.runPromise));
