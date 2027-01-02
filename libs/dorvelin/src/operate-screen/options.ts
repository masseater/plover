import { Array as Arr, DateTime, Option, Predicate, Record as Rec, Redacted, pipe } from "effect";

import { confirmOf, isHidden, isMarkedSecret, spokenName } from "#/agent-marks/index.ts";
import { OPTION_ATTRIBUTE } from "#/describe-part/index.ts";
import type { AgentAsk, AgentOption } from "#/describe-part/index.ts";

import type { FoundPart } from "./parts.ts";

/**
 * @hime5 dorvelin.operate-screen.redacted
 * @internal
 */
export const REDACTED = "[redacted]";

/**
 * @hime5 dorvelin.operate-screen.option-view
 * @stability experimental
 */
export interface AgentOptionView extends AgentOption {
  readonly needsPerson?: string | undefined;
}

/** @hime5 dorvelin.operate-screen.drawn */
type Drawn = Readonly<Record<string, readonly Element[]>>;

const drawnIn = (part: FoundPart): Drawn =>
  pipe(
    part.anchors,
    Arr.flatMap((anchor) => Arr.fromIterable(anchor.querySelectorAll(`[${OPTION_ATTRIBUTE}]`))),
    Arr.groupBy((option) => option.getAttribute(OPTION_ATTRIBUTE) ?? ""),
  );

const drawnAs = (drawn: Drawn, value: string): readonly Element[] =>
  pipe(
    Rec.get(drawn, value),
    Option.getOrElse(() => []),
  );

const isAny =
  (drawn: Drawn, holds: (element: Element) => boolean) =>
  (value: string): boolean =>
    pipe(drawnAs(drawn, value), Arr.some(holds));

const questionIn = (drawn: Drawn, value: string): Option.Option<string> =>
  pipe(drawnAs(drawn, value), Arr.findFirst(confirmOf));

/** @internal */
export const flagged = (flag: boolean | undefined): Option.Option<boolean> =>
  pipe(Option.fromUndefinedOr(flag), Option.filter(Boolean));

const offered = ({ description }: FoundPart): readonly AgentOption[] =>
  description.face.options ?? [];

/** @internal */
export const isUndrawn = (part: FoundPart): boolean =>
  part.description.face.open === false &&
  Arr.isReadonlyArrayNonEmpty(offered(part)) &&
  Rec.isEmptyReadonlyRecord(drawnIn(part));

const viewIn =
  (drawn: Drawn) =>
  (option: AgentOption): AgentOptionView => {
    const { value, disabled } = option;
    const needsPerson = pipe(questionIn(drawn, value), Option.getOrUndefined);
    if (isAny(drawn, isMarkedSecret)(value)) {
      return {
        value: REDACTED,
        label: REDACTED,
        disabled: Option.getOrUndefined(flagged(disabled)),
        needsPerson,
      };
    }
    const text = pipe(
      Arr.head(drawnAs(drawn, value)),
      Option.map(spokenName),
      Option.getOrUndefined,
    );
    return {
      ...option,
      label: option.label ?? text,
      disabled: Option.getOrUndefined(flagged(disabled)),
      needsPerson,
    };
  };

/** @internal */
export const optionsOf = (part: FoundPart): readonly AgentOptionView[] => {
  if (isUndrawn(part)) {
    return [];
  }
  const drawn = drawnIn(part);
  const isKept = isAny(drawn, isHidden);
  return pipe(
    offered(part),
    Arr.filter(({ value }) => !isKept(value)),
    Arr.map(viewIn(drawn)),
  );
};

/** @internal */
export const plain = (value: unknown): unknown => {
  if (DateTime.isDateTime(value)) {
    return DateTime.formatIso(value);
  }
  if (Redacted.isRedacted(value)) {
    return REDACTED;
  }
  if (Arr.isArray(value)) {
    return pipe(value, Arr.map(plain));
  }
  return value;
};

/** @internal */
export const valueShown = (part: FoundPart): unknown => {
  const { value } = part.description.face;
  if (part.secret && Predicate.isNotUndefined(value)) {
    return REDACTED;
  }
  const drawn = drawnIn(part);
  const isKept = isAny(drawn, (element) => isHidden(element) || isMarkedSecret(element));
  const shown = (inner: unknown): unknown => {
    if (Predicate.isString(inner) && isKept(inner)) {
      return REDACTED;
    }
    if (Arr.isArray(inner)) {
      return pipe(inner, Arr.map(shown));
    }
    return plain(inner);
  };
  return shown(value);
};

/** @internal */
export const wordsIn = (value: unknown): readonly string[] => {
  if (Predicate.isString(value)) {
    return [value];
  }
  if (Arr.isArray(value)) {
    return pipe(value, Arr.flatMap(wordsIn));
  }
  if (Predicate.isObject(value)) {
    return pipe(Rec.values({ ...value }), Arr.flatMap(wordsIn));
  }
  return [];
};

const isByPlace = (value: unknown): boolean =>
  Predicate.isObject(value) && pipe(Rec.values({ ...value }), Arr.some(Predicate.isNumber));

const movedFrom = (part: FoundPart, value: unknown): readonly string[] => {
  if (Predicate.hasProperty(value, "from") && Predicate.isNumber(value.from)) {
    return pipe(
      Arr.get(offered(part), value.from),
      Option.map((option) => option.value),
      Option.toArray,
    );
  }
  return [];
};

const leftOut = (part: FoundPart, value: unknown): readonly string[] => {
  if (Arr.isArray(value)) {
    return pipe(wordsIn(part.description.face.value), Arr.difference(wordsIn(value)));
  }
  return [];
};

/**
 * @hime5 dorvelin.operate-screen.kept-back
 * @internal
 */
export type KeptBack = Readonly<{ outcome: "invalid" | "denied"; reason: string }>;

/** @internal */
export const keptBack = (part: FoundPart, { value }: AgentAsk): Option.Option<KeptBack> => {
  const isKept = isAny(drawnIn(part), isHidden);
  const named = pipe(wordsIn(value), Arr.findFirst(isKept));
  if (Option.isSome(named)) {
    return Option.some({ outcome: "invalid", reason: `no option ${named.value}` });
  }
  const hides = pipe(
    offered(part),
    Arr.some((option) => isKept(option.value)),
  );
  if ((hides && isByPlace(value)) || pipe(leftOut(part, value), Arr.some(isKept))) {
    return Option.some({
      outcome: "denied",
      reason: "this would change an item that the app hides from you",
    });
  }
  return Option.none();
};

const isHeld = (part: FoundPart, value: unknown): ((word: string) => boolean) => {
  const held = wordsIn(part.description.face.value);
  return (word) => Arr.isArray(value) && pipe(held, Arr.contains(word));
};

/** @internal */
export const questionFor = (part: FoundPart, { value }: AgentAsk): Option.Option<string> => {
  const drawn = drawnIn(part);
  const isUnchanged = isHeld(part, value);
  const changed = pipe(
    [...wordsIn(value), ...movedFrom(part, value)],
    Arr.filter((word) => !isUnchanged(word)),
    Arr.appendAll(leftOut(part, value)),
  );
  return pipe(
    changed,
    Arr.findFirst((word) => questionIn(drawn, word)),
    Option.orElse(() => confirmOf(part.element)),
  );
};
