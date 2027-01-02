import { Effect, Array as Arr, Option, Schema, String as Str, pipe } from "effect";
import { Positioning } from "effect/ui/kit";

import { behavior } from "#/behaviors/index.ts";
import { caretRect, putCaret, readCaret } from "#/caret/index.ts";
import type { Caret } from "#/caret/index.ts";
import { KEY } from "#/keys.ts";
import { START_INDEX } from "#/numbers.ts";

/**
 * @hime5 dorvelin.trigger-menu.writing
 * @internal
 */
export const Writing = Schema.Struct({
  mark: Schema.String,
  query: Schema.String,
  start: Schema.Finite,
  end: Schema.Finite,
  rect: Positioning.Rect,
});

/** @internal */
export type Written = typeof Writing.Type;

/**
 * @hime5 dorvelin.trigger-menu.trigger-told
 * @internal
 */
export type TriggerTold = { readonly key: string } | { readonly writing: Written | null };

/** @internal */
export type Found = Omit<Written, "rect">;

/** @internal */
export const triggerIn = (
  marks: readonly string[],
  { text, start: caret, end }: Caret,
): Option.Option<Found> => {
  const before = pipe(text, Str.slice(START_INDEX, caret));
  const word = pipe(
    before,
    Str.split(/\s/u),
    Arr.last,
    Option.getOrElse(() => ""),
  );
  return pipe(
    marks,
    Arr.findFirst((mark) => caret === end && pipe(word, Str.startsWith(mark))),
    Option.map((mark) => ({
      mark,
      query: pipe(word, Str.slice(Str.length(mark))),
      start: caret - Str.length(word),
      end: caret,
    })),
  );
};

const MENU_KEYS = [KEY.ArrowUp, KEY.ArrowDown, KEY.Enter, KEY.Tab, KEY.Escape] as const;

/** @hime5 dorvelin.trigger-menu.settle-millis */
const SETTLE = 16;

const CARET_KEYS = [KEY.ArrowLeft, KEY.ArrowRight, KEY.Home, KEY.End] as const;

const putBefore = Effect.fnUntraced(function* putBefore(
  node: HTMLElement,
  tail: number,
): Effect.fn.Return<void> {
  node.focus();
  const length = pipe(
    readCaret(node),
    Option.map(({ text }) => Str.length(text)),
    Option.getOrElse(() => tail),
  );
  yield* putCaret(node, length - tail);
});

/**
 * @internal
 */
export const WatchTrigger = behavior<TriggerTold>()(
  "DorvelinWatchTrigger",
  { marks: Schema.Array(Schema.String), open: Schema.Boolean, picks: Schema.Finite },
  ({ node, signal, latest, tell, whenChanged, after, run }) =>
    Effect.sync(() => {
      const state = { tail: START_INDEX, picks: latest().picks };
      const look = (): void => {
        const writing = pipe(
          readCaret(node),
          Option.filter(() => node.matches(":focus")),
          Option.flatMap((caret) => {
            state.tail = Str.length(caret.text) - caret.end;
            return triggerIn(latest().marks, caret);
          }),
          Option.map((found) => ({ ...found, rect: caretRect(node, found.start) })),
          Option.getOrNull,
        );
        tell({ writing });
      };
      const listen = { signal, capture: true } as const;
      const taken = (event: KeyboardEvent): void => {
        const { key, isComposing, shiftKey } = event;
        if (latest().open && !isComposing && !shiftKey && Arr.contains(MENU_KEYS, key)) {
          event.preventDefault();
          event.stopImmediatePropagation();
          tell({ key });
        }
      };
      node.addEventListener("keydown", taken, listen);
      for (const name of ["input", "click", "blur"] as const) {
        node.addEventListener(name, look, { signal });
      }
      node.addEventListener(
        "keyup",
        ({ key }) => {
          if (Arr.contains(CARET_KEYS, key)) {
            look();
          }
        },
        { signal },
      );
      whenChanged(({ picks }) => {
        if (picks !== state.picks) {
          state.picks = picks;
          after(SETTLE, () => {
            run(putBefore(node, state.tail));
          });
        }
      });
    }),
);
