import { Array as Arr, Effect, MutableHashMap, Option, pipe } from "effect";

import { claimedBy } from "./marks.ts";
import type { Held, Mark, Marks } from "./marks.ts";

/** @internal */
export const memoryMarks = (): Marks => {
  const kept = MutableHashMap.empty<string, Held>();
  const cleared = (now: number): void => {
    for (const [name, { until }] of Arr.fromIterable(kept)) {
      if (until <= now) {
        MutableHashMap.remove(kept, name);
      }
    }
  };
  const whenHeld = ({ name, holder }: Mark, change: () => void): Effect.Effect<void> =>
    Effect.sync(() => {
      const mine = pipe(
        MutableHashMap.get(kept, name),
        Option.exists((held) => held.holder === holder),
      );
      if (mine) {
        change();
      }
    });
  return {
    claim: (mark, { now, until }) =>
      Effect.sync(() => {
        cleared(now);
        const held = pipe(
          MutableHashMap.get(kept, mark.name),
          Option.getOrElse(() => ({ holder: mark.holder, record: Option.none(), until })),
        );
        MutableHashMap.set(kept, mark.name, held);
        return claimedBy(mark)(held);
      }),
    finish: (mark, record, until) =>
      whenHeld(mark, () => {
        MutableHashMap.set(kept, mark.name, {
          holder: mark.holder,
          record: Option.some(record),
          until,
        });
      }),
    release: (mark) =>
      whenHeld(mark, () => {
        MutableHashMap.remove(kept, mark.name);
      }),
  };
};
