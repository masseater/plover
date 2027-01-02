import { Array as Arr, Effect, MutableRef, String as Str, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { bodiesOf, senderOf } from "./sender.ts";
import type { Sender } from "./sender.ts";

/** @hime5 plover.sender.test.item-bytes */
const ITEM_BYTES = 1000;

/** @hime5 plover.sender.test.request-bytes */
const REQUEST_BYTES = 30_720;

/** @hime5 plover.sender.test.request-items */
const REQUEST_ITEMS = 256;

/** @hime5 plover.sender.test.many */
const MANY = 300;

/** @hime5 plover.sender.test.large */
const LARGE = Str.repeat(ITEM_BYTES * MANY)("x");

const joined = (items: readonly string[]): string => Arr.join(items, ",");

const itemsOf = (body: string): readonly string[] => Str.split(body, ",");

/** @hime5 plover.sender.test.bodies */
type Bodies = MutableRef.MutableRef<readonly string[]>;

const opened = (bodies: Bodies): Effect.Effect<Sender<string>> =>
  senderOf<string>({
    encode: joined,
    delay: "1 millis",
    post: (body) =>
      Effect.sync(() => {
        MutableRef.update(bodies, Arr.append(body));
      }),
  });

test("続けて送る 2 回が keepalive の 60 KiB に一緒に収まるよう、1 回を 30 KiB までに分ける", () => {
  const items = Arr.makeBy(MANY, (index) => `${index}${Str.repeat(ITEM_BYTES)("x")}`);
  const bodies = bodiesOf(items, joined);

  expect(pipe(bodies, Arr.flatMap(itemsOf))).toStrictEqual(items);
  expect(
    pipe(
      bodies,
      Arr.every((body) => body.length <= REQUEST_BYTES),
    ),
  ).toBe(true);
});

test("小さくても、1 回を受け口の上限の 256 件までに分ける", () => {
  const items = Arr.makeBy(MANY, String);
  const bodies = bodiesOf(items, joined);

  expect(pipe(bodies, Arr.flatMap(itemsOf))).toStrictEqual(items);
  expect(
    pipe(
      bodies,
      Arr.every((body) => itemsOf(body).length <= REQUEST_ITEMS),
    ),
  ).toBe(true);
});

test("1 件だけで大きすぎるものは分けずにそのまま送る", () => {
  expect(bodiesOf([LARGE], joined)).toStrictEqual([LARGE]);
});

const left = Effect.fn(function* left({ push, flush }: Sender<string>): Effect.fn.Return<void> {
  push("timer");
  yield* Effect.sleep("20 millis");
  push("pagehide");
  flush();
  push("visibilitychange");
  push("same turn");
  flush();
  push(LARGE);
  flush();
});

test("間を置いて書いたログは時間が来たら送り、ページが隠れたらその場で送り出す", () =>
  Effect.gen(function* leaves() {
    const bodies: Bodies = MutableRef.make<readonly string[]>([]);
    yield* opened(bodies).pipe(Effect.flatMap(left));

    expect(MutableRef.get(bodies)).toStrictEqual([
      "timer",
      "pagehide",
      "visibilitychange,same turn",
      LARGE,
    ]);
  }).pipe(Effect.runPromise));
