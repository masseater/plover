import {
  Effect,
  Array as Arr,
  MutableRef,
  Number as Num,
  Option,
  Schema,
  String as Str,
  pipe,
} from "effect";

import { behavior } from "#/behavior.ts";
import { isOnEdge, readCaret } from "#/caret/index.ts";
import { KEY } from "#/keys.ts";
import { LOWEST_ALLOWED, ORIGIN, START_INDEX } from "#/numbers.ts";

/** @hime5 dorvelin.behaviors.kept-entries */
const KEPT = 100;

/** @stability experimental */
export const remembered = (
  entries: readonly string[],
  text: string,
  most: number = KEPT,
): readonly string[] => {
  if (Str.isEmpty(Str.trim(text))) {
    return entries;
  }
  return pipe(
    entries,
    Arr.filter((entry) => entry !== text),
    Arr.append(text),
    Arr.takeRight(most),
  );
};

/** @hime5 dorvelin.behaviors.recall-field */
type Field = HTMLInputElement | HTMLTextAreaElement;

/** @hime5 dorvelin.behaviors.recalling */
interface Recalling {
  readonly back: number;
  readonly draft: string;
  readonly shown: string;
  readonly at: number;
}

/** @hime5 dorvelin.behaviors.not-recalling */
const RESTING: Recalling = { back: START_INDEX, draft: "", shown: "", at: START_INDEX };

/** @hime5 dorvelin.behaviors.recall-drawn */
const DRAWN = 100;

const recallingIn = (held: Recalling, field: Field, now: number): Recalling => {
  if (field.value !== held.shown && now - held.at > DRAWN) {
    return RESTING;
  }
  return held;
};

const isEdge = (field: HTMLElement, key: string): boolean =>
  pipe(
    readCaret(field),
    Option.exists((caret) => isOnEdge(caret, key)),
  );

/** @stability experimental */
export const RecallInput = behavior<string>()(
  "DorvelinRecallInput",
  { entries: Schema.Array(Schema.String) },
  ({ node, signal, latest, tell }) =>
    Effect.sync(() => {
      const recalling = MutableRef.make(RESTING);
      const recall = (field: Field, by: number, at: number): boolean => {
        const { entries } = latest();
        const { back, draft } = recallingIn(MutableRef.get(recalling), field, at);
        const next = back + by;
        if (!Num.between(next, { minimum: LOWEST_ALLOWED, maximum: Arr.length(entries) })) {
          return false;
        }
        const kept = [draft, field.value][Number(back === ORIGIN)] ?? "";
        const shown = pipe(
          Arr.get(entries, Arr.length(entries) - next),
          Option.getOrElse(() => kept),
        );
        MutableRef.set(recalling, { back: next, draft: kept, shown, at });
        tell(shown);
        return true;
      };
      node.addEventListener(
        "keydown",
        (event) => {
          const { target, key } = event;
          const isField =
            target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
          if (!isField || event.isComposing || event.shiftKey || !isEdge(target, key)) {
            return;
          }
          const by = Number(key === KEY.ArrowUp) - Number(key === KEY.ArrowDown);
          if (recall(target, by, event.timeStamp)) {
            event.preventDefault();
          }
        },
        { signal },
      );
      node.addEventListener(
        "input",
        () => {
          MutableRef.set(recalling, RESTING);
        },
        { signal },
      );
    }),
);
