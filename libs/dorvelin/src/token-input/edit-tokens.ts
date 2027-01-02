import {
  Effect,
  Array as Arr,
  Boolean as Bool,
  Option,
  Predicate,
  Schema,
  String as Str,
  pipe,
} from "effect";

import { behavior } from "#/behaviors/index.ts";
import { isOnEdge, putCaret, readCaret } from "#/caret/index.ts";
import type { Caret } from "#/caret/index.ts";
import { KEY } from "#/keys.ts";
import { AFTER_HEAD, NO_AMOUNT, PLACE_STEP, SINGLE_UNIT, START_INDEX } from "#/numbers.ts";
import { SubmitKey, isSubmit } from "#/submit-key.ts";
import type { AnySubmitKey } from "#/submit-key.ts";

import { TextSegment, isSameText, plainText, tidied } from "./segments.ts";
import type { Segment } from "./segments.ts";

/** @hime5 dorvelin.token-input.token-class */
const TOKEN = "[data-token]";

const tokenIn = (node: HTMLElement): readonly Segment[] => {
  const { token: value = "", tokenKind } = node.dataset;
  const kind = pipe(
    Option.fromUndefinedOr(tokenKind),
    Option.filter(Str.isNonEmpty),
    Option.getOrUndefined,
  );
  return [TextSegment.Token({ token: { value, label: node.textContent, kind } })];
};

const segmentsAt = (node: Node): readonly Segment[] => {
  if (node instanceof HTMLElement && node.matches(TOKEN)) {
    return tokenIn(node);
  }
  if (node instanceof HTMLBRElement) {
    const text = Str.repeat(Number(Predicate.isNotNull(node.nextSibling)))("\n");
    return [TextSegment.Words({ text })];
  }
  if (node instanceof Text) {
    return [TextSegment.Words({ text: node.data })];
  }
  return pipe(Arr.fromIterable(node.childNodes), Arr.flatMap(segmentsAt));
};

const written = (owner: Document, segment: Segment): Node =>
  TextSegment.match(segment, {
    Words: ({ text }): Node => owner.createTextNode(text),
    Token: ({ token }): Node => {
      const node = owner.createElement("span");
      node.dataset["token"] = token.value;
      node.dataset["tokenKind"] = token.kind ?? "";
      node.contentEditable = "false";
      node.textContent = token.label;
      return node;
    },
  });

const endsInBreak = (segments: readonly Segment[]): boolean =>
  Str.endsWith("\n")(plainText(segments));

const readSegments = (node: HTMLElement): readonly Segment[] => {
  const segments = tidied(segmentsAt(node));
  if (!endsInBreak(segments)) {
    return segments;
  }
  return pipe(
    Arr.last(segments),
    Option.map((last) =>
      TextSegment.match(last, {
        Words: ({ text }): Segment =>
          TextSegment.Words({ text: Str.slice(START_INDEX, -PLACE_STEP)(text) }),
        Token: (token): Segment => token,
      }),
    ),
    Option.map((last) => tidied([...Arr.dropRight(segments, AFTER_HEAD), last])),
    Option.getOrElse(() => segments),
  );
};

const drawn = (segments: readonly Segment[]): readonly Segment[] => [
  ...segments,
  ...pipe(
    [TextSegment.Words({ text: "\n" })],
    Arr.filter(() => endsInBreak(segments)),
  ),
];

const write = Effect.fnUntraced(function* write(
  node: HTMLElement,
  segments: readonly Segment[],
): Effect.fn.Return<void> {
  const before = pipe(
    readCaret(node),
    Option.filter(() => node.matches(":focus")),
  );
  node.replaceChildren(
    ...pipe(
      drawn(segments),
      Arr.map((segment) => written(node.ownerDocument, segment)),
    ),
  );
  if (Option.isSome(before)) {
    const { text, end } = before.value;
    const all = pipe(
      readCaret(node),
      Option.map((caret) => Str.length(caret.text)),
      Option.getOrElse(() => NO_AMOUNT),
    );
    yield* putCaret(node, all - Str.length(text) + end);
  }
});

/**
 * @hime5 dorvelin.token-input.edited
 * @internal
 */
export const Edited = Schema.Struct({
  value: Schema.Array(TextSegment),
  revision: Schema.Finite,
});

/**
 * @hime5 dorvelin.token-input.token-told
 * @internal
 */
export type TokenTold =
  | { readonly edited: typeof Edited.Type }
  | { readonly recalled: number }
  | { readonly submitted: true };

const recallBy = (caret: Option.Option<Caret>, key: string): Option.Option<number> =>
  pipe(
    caret,
    Option.filter((given) => isOnEdge(given, key)),
    Option.map(() =>
      Bool.match(key === KEY.ArrowUp, { onTrue: () => SINGLE_UNIT, onFalse: () => -PLACE_STEP }),
    ),
  );

const submits = (
  { key, isComposing, shiftKey, ctrlKey, metaKey }: KeyboardEvent,
  submitKey: AnySubmitKey,
): boolean =>
  isSubmit(submitKey, {
    key,
    composing: isComposing,
    shift: shiftKey,
    ctrl: ctrlKey,
    meta: metaKey,
  });

/**
 * @internal
 */
export const EditTokens = behavior<TokenTold>()(
  "DorvelinEditTokens",
  {
    value: Schema.Array(TextSegment),
    revision: Schema.Finite,
    submitKey: SubmitKey,
    locked: Schema.Boolean,
    recalls: Schema.Boolean,
  },
  ({ node, signal, latest, tell, whenChanged, run }) =>
    Effect.gen(function* attach() {
      const state = { revision: latest().revision };
      yield* write(node, latest().value);
      const edited = (): void => {
        state.revision += PLACE_STEP;
        tell({ edited: { value: readSegments(node), revision: state.revision } });
      };
      node.addEventListener(
        "input",
        (event) => {
          if (!(event instanceof InputEvent && event.isComposing)) {
            edited();
          }
        },
        { signal },
      );
      node.addEventListener("compositionend", edited, { signal });
      node.addEventListener(
        "keydown",
        (event) => {
          if (latest().locked || event.isComposing) {
            return;
          }
          if (submits(event, latest().submitKey)) {
            event.preventDefault();
            tell({ submitted: true });
          }
          const isPlain = !event.shiftKey && !event.ctrlKey && !event.metaKey;
          const recalled = recallBy(readCaret(node), event.key);
          if (latest().recalls && isPlain && Option.isSome(recalled)) {
            event.preventDefault();
            tell({ recalled: recalled.value });
          }
        },
        { signal },
      );
      whenChanged(({ value, revision }) => {
        if (revision >= state.revision && !isSameText(readSegments(node), value)) {
          run(write(node, value));
        }
      });
    }),
);
