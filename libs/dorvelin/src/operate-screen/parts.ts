import { Array as Arr, Number as Num, Option, Order, String as Str, pipe } from "effect";

import { isHidden, isSecret } from "#/agent-marks/index.ts";
import { eventOf, EXCHANGE, markerOf } from "#/describe-part/index.ts";
import type { AgentAsk, Description, Reply } from "#/describe-part/index.ts";
import { NO_AMOUNT } from "#/numbers.ts";

import { folded, nameOf } from "./name.ts";

/**
 * @hime5 dorvelin.operate-screen.part
 * @internal
 */
export interface FoundPart {
  readonly ref: string;
  readonly name: string;
  readonly element: Element;
  readonly anchors: readonly Element[];
  readonly description: Description;
  readonly secret: boolean;
}

/**
 * @hime5 dorvelin.operate-screen.refs
 * @internal
 */
export interface Refs {
  readonly of: (kind: string, element: Element) => string;
}

/** @internal */
export const makeRefs = (): Refs => {
  const known = new WeakMap<Element, Map<string, string>>();
  const counts = new Map<string, number>();
  const counted = (kind: string): string => {
    const count = Num.increment(counts.get(kind) ?? NO_AMOUNT);
    counts.set(kind, count);
    return `${kind}-${count}`;
  };
  return {
    of: (kind, element): string =>
      known
        .getOrInsertComputed(element, () => new Map<string, string>())
        .getOrInsertComputed(kind, () => counted(kind)),
  };
};

/** @internal */
export const asked = (
  element: Element,
  kind: string,
  ask: Option.Option<AgentAsk>,
): Option.Option<Reply> => {
  const shared = EXCHANGE;
  const replies: Reply[] = [];
  shared.asked = Option.some({ ask, element, answer: (reply) => replies.push(reply) });
  element.dispatchEvent(new CustomEvent(eventOf(kind)));
  shared.asked = Option.none();
  return Arr.head(replies);
};

/** @internal */
export const describedAt = (element: Element, kind: string): Option.Option<Description> =>
  pipe(
    asked(element, kind, Option.none()),
    Option.flatMap((reply) => {
      if (reply.tag === "described") {
        return Option.some(reply.description);
      }
      return Option.none();
    }),
  );

const ownsField =
  (element: Element, kind: string) =>
  (field: Element): boolean =>
    pipe(
      Arr.fromIterable(EXCHANGE.kinds),
      Arr.map((known) => Option.fromNullOr(field.closest(`[${markerOf(known)}]`))),
      Arr.getSomes,
      Arr.every(
        (owner) =>
          owner === element || !element.contains(owner) || owner.hasAttribute(markerOf(kind)),
      ),
    );

const partOf = (
  refs: Refs,
  kind: string,
  anchors: Arr.NonEmptyReadonlyArray<Anchored>,
): FoundPart => {
  const [first] = anchors;
  const elements = pipe(
    anchors,
    Arr.map(({ element }) => element),
  );
  return {
    ref: refs.of(kind, first.element),
    name: nameOf(elements),
    element: first.element,
    anchors: elements,
    description: first.description,
    secret:
      first.description.face.secret === true ||
      pipe(
        elements,
        Arr.some((element) => isSecret(element, ownsField(element, kind))),
      ),
  };
};

/** @hime5 dorvelin.operate-screen.anchored */
interface Anchored {
  readonly element: Element;
  readonly description: Description;
}

const ofKind = (root: ParentNode, refs: Refs, kind: string): readonly FoundPart[] => {
  const owners = new Map<object, Arr.NonEmptyReadonlyArray<Anchored>>();
  for (const element of root.querySelectorAll(`[${markerOf(kind)}]`)) {
    if (!isHidden(element)) {
      for (const description of Option.toArray(describedAt(element, kind))) {
        const { owner } = description;
        const before = owners.get(owner) ?? [];
        owners.set(owner, pipe(before, Arr.append({ element, description })));
      }
    }
  }
  return pipe(
    Arr.fromIterable(owners.values()),
    Arr.map((anchors) => partOf(refs, kind, anchors)),
  );
};

const isAfter = (one: Element, other: Element): boolean => {
  const { DOCUMENT_POSITION_CONTAINED_BY: within, DOCUMENT_POSITION_FOLLOWING: after } = Node;
  const position = one.compareDocumentPosition(other);
  return position === after || position === after + within;
};

const inDocumentOrder: Order.Order<FoundPart> = Order.make((one, other) =>
  Order.Boolean(isAfter(other.element, one.element), isAfter(one.element, other.element)),
);

/** @internal */
export const partsIn = (root: ParentNode, refs: Refs): readonly FoundPart[] =>
  pipe(
    Arr.fromIterable(EXCHANGE.kinds),
    Arr.flatMap((kind) => ofKind(root, refs, kind)),
    (found) => Arr.sort(found, inDocumentOrder),
  );

/** @internal */
export const wordsOf = (text: string): readonly string[] =>
  pipe(folded(text), Str.split(" "), Arr.filter(Str.isNonEmpty));

/** @internal */
export const hasWords = (text: string, words: readonly string[]): boolean => {
  const within = folded(text);
  return pipe(
    words,
    Arr.every((word) => pipe(within, Str.includes(word))),
  );
};

const containing = (parts: readonly FoundPart[], wanted: string): readonly FoundPart[] => {
  const words = wordsOf(wanted);
  if (Arr.isReadonlyArrayEmpty(words)) {
    return [];
  }
  return pipe(
    parts,
    Arr.filter(({ name }) => hasWords(name, words)),
  );
};

/** @internal */
export const matching = (parts: readonly FoundPart[], wanted: string): readonly FoundPart[] => {
  const byRef = pipe(
    parts,
    Arr.filter(({ ref }) => ref === wanted),
  );
  if (Arr.isReadonlyArrayNonEmpty(byRef)) {
    return byRef;
  }
  const exact = pipe(
    parts,
    Arr.filter(({ name }) => folded(name) === folded(wanted)),
  );
  if (Arr.isReadonlyArrayNonEmpty(exact)) {
    return exact;
  }
  return containing(parts, wanted);
};
