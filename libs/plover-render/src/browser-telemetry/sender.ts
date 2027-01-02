import { Array as Arr, Effect, MutableRef, pipe } from "effect";
import type { Duration } from "effect";

/** @hime5 plover.sender.keepalive-budget-bytes */
const KEEPALIVE_BUDGET_BYTES = 61_440;

/** @hime5 plover.sender.max-items */
const MAX_ITEMS = 256;

/** @hime5 plover.sender.halves */
const HALVES = 2;

/** @hime5 plover.sender.only-entry */
const ONLY_ENTRY = 1;

/** @hime5 plover.sender.chunk-bytes */
const CHUNK_BYTES = KEEPALIVE_BUDGET_BYTES / HALVES;

/** @internal */
export type Encode<Item> = (items: Arr.NonEmptyReadonlyArray<Item>) => string;

/**
 * @hime5 plover.sender.post
 * @internal
 */
export type Post = (body: string) => Effect.Effect<void>;

/** @internal */
export type Sender<Item> = Readonly<{ push: (item: Item) => void; flush: () => void }>;

/** @internal */
export type Sending<Item> = Readonly<{ encode: Encode<Item>; post: Post; delay: Duration.Input }>;

const bytesOf = (text: string): number => new TextEncoder().encode(text).byteLength;

/** @internal */
export const bodiesOf = <Item>(
  items: Arr.NonEmptyReadonlyArray<Item>,
  encode: Encode<Item>,
): readonly string[] => {
  const body = encode(items);
  const fits = items.length <= MAX_ITEMS && bytesOf(body) <= CHUNK_BYTES;
  if (items.length <= ONLY_ENTRY || fits) {
    return [body];
  }
  return pipe(
    items,
    Arr.chunksOf(Math.ceil(items.length / HALVES)),
    Arr.flatMap((half) => bodiesOf(half, encode)),
  );
};

/** @internal */
export const senderOf = <Item>({
  encode,
  post,
  delay,
}: Sending<Item>): Effect.Effect<Sender<Item>> =>
  Effect.sync(() => {
    const queued = MutableRef.make<readonly Item[]>([]);
    const waiting = MutableRef.make(false);
    const flush = (): void => {
      const items = MutableRef.getAndSet(queued, []);
      if (Arr.isReadonlyArrayNonEmpty(items)) {
        for (const body of bodiesOf(items, encode)) {
          Effect.runFork(post(body));
        }
      }
    };
    const due = Effect.sleep(delay).pipe(
      Effect.andThen(
        Effect.sync(() => {
          MutableRef.set(waiting, false);
          flush();
        }),
      ),
    );
    const push = (item: Item): void => {
      const items = MutableRef.updateAndGet(queued, Arr.append(item));
      if (items.length >= MAX_ITEMS) {
        flush();
      } else if (!MutableRef.getAndSet(waiting, true)) {
        Effect.runFork(due);
      }
    };
    return { push, flush };
  });
