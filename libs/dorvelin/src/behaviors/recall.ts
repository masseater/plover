import {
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
import { ZERO } from "#/numbers.ts";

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

/** @hime5 dorvelin.behaviors.recalling */
interface Recalling {
  readonly back: number;
  readonly draft: string;
}

const isEdge = (field: HTMLElement, key: string): boolean =>
  pipe(
    readCaret(field),
    Option.exists((caret) => isOnEdge(caret, key)),
  );

/** @stability experimental */
export const RecallInput = behavior<string>()(
  "DorvelinRecallInput",
  { entries: Schema.Array(Schema.String) },
  ({ node, signal, latest, tell }) => {
    const recalling = MutableRef.make<Recalling>({ back: ZERO, draft: "" });
    const recall = (field: HTMLInputElement | HTMLTextAreaElement, by: number): boolean => {
      const { entries } = latest();
      const { back, draft } = MutableRef.get(recalling);
      const next = back + by;
      if (!Num.between(next, { minimum: ZERO, maximum: Arr.length(entries) })) {
        return false;
      }
      const kept = [draft, field.value][Number(back === ZERO)] ?? "";
      MutableRef.set(recalling, { back: next, draft: kept });
      const entry = Arr.get(entries, Arr.length(entries) - next);
      tell(Option.getOrElse(entry, () => kept));
      return true;
    };
    node.addEventListener(
      "keydown",
      (event) => {
        const { target, key } = event;
        const isField = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
        if (!isField || event.isComposing || event.shiftKey || !isEdge(target, key)) {
          return;
        }
        const by = Number(key === KEY.ArrowUp) - Number(key === KEY.ArrowDown);
        if (recall(target, by)) {
          event.preventDefault();
        }
      },
      { signal },
    );
    node.addEventListener(
      "input",
      () => {
        MutableRef.set(recalling, { back: ZERO, draft: "" });
      },
      { signal },
    );
  },
);
