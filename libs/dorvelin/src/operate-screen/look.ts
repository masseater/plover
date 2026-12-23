import { Array as Arr, DateTime, Option, Predicate, Record as Rec, Redacted, pipe } from "effect";

import { OPTION_ATTRIBUTE } from "#/describe-part/index.ts";
import type { AgentAction, AgentFace, AgentOption } from "#/describe-part/index.ts";

import { confirmOf } from "./marks.ts";
import { errorOf, textOf } from "./name.ts";
import { hasWords, wordsOf } from "./parts.ts";
import type { FoundPart } from "./parts.ts";

/** @hime5 dorvelin.operate-screen.redacted */
const REDACTED = "[redacted]";

/** @hime5 dorvelin.operate-screen.options-in-list */
const OPTIONS_IN_LIST = 20;

/**
 * @hime5 dorvelin.operate-screen.part-view
 * @stability experimental
 */
export interface AgentPartView extends Omit<AgentFace, "secret" | "more"> {
  readonly ref: string;
  readonly kind: string;
  readonly name: string;
  readonly optionCount?: number | undefined;
  readonly moreOptions?: boolean | undefined;
  readonly error?: string | undefined;
  readonly hidden?: boolean | undefined;
  readonly needsPerson?: string | undefined;
  readonly actions: readonly string[];
}

const flagged = (flag: boolean | undefined): boolean | undefined =>
  pipe(Option.fromUndefinedOr(flag), Option.filter(Boolean), Option.getOrUndefined);

const optionTexts = (part: FoundPart): ReadonlyMap<string, string> =>
  pipe(
    part.anchors,
    Arr.flatMap((anchor) => Arr.fromIterable(anchor.querySelectorAll(`[${OPTION_ATTRIBUTE}]`))),
    Arr.map((option): readonly [string, string] => [
      option.getAttribute(OPTION_ATTRIBUTE) ?? "",
      textOf(option),
    ]),
    (entries) => new Map(entries),
  );

/** @internal */
export const optionsOf = (part: FoundPart): readonly AgentOption[] => {
  const texts = optionTexts(part);
  return pipe(
    part.description.face.options ?? [],
    Arr.map((option) => ({
      ...option,
      label: option.label ?? texts.get(option.value),
      disabled: flagged(option.disabled),
    })),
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

const hiddenValue = (part: FoundPart, value: unknown): unknown => {
  if (part.secret && Predicate.isNotUndefined(value)) {
    return REDACTED;
  }
  return plain(value);
};

const shownOptions = (part: FoundPart): Partial<AgentPartView> => {
  const options = optionsOf(part);
  if (part.secret || Arr.isReadonlyArrayEmpty(options)) {
    return {};
  }
  return {
    options: pipe(options, Arr.take(OPTIONS_IN_LIST)),
    optionCount: Arr.length(options),
    moreOptions: flagged(part.description.face.more),
  };
};

const shownText = (part: FoundPart): string | undefined =>
  pipe(
    Option.fromUndefinedOr(part.description.face.text),
    Option.map((text) => {
      if (part.secret) {
        return REDACTED;
      }
      return text;
    }),
    Option.getOrUndefined,
  );

/** @internal */
export const isOutOfSight = (part: FoundPart): boolean =>
  pipe(
    part.anchors,
    Arr.every((anchor) => !anchor.checkVisibility({ visibilityProperty: true })),
  );

/** @internal */
export const viewOf = (part: FoundPart): AgentPartView => {
  const { face, kind, actions } = part.description;
  return {
    ref: part.ref,
    kind,
    name: part.name,
    value: hiddenValue(part, face.value),
    text: shownText(part),
    open: face.open,
    ...shownOptions(part),
    min: face.min,
    max: face.max,
    step: face.step,
    error: pipe(errorOf(part.anchors), Option.getOrUndefined),
    disabled: flagged(face.disabled),
    readOnly: flagged(face.readOnly),
    required: flagged(face.required),
    busy: flagged(face.busy),
    mixed: flagged(face.mixed),
    hidden: flagged(isOutOfSight(part)),
    needsPerson: pipe(confirmOf(part.element), Option.getOrUndefined),
    actions: pipe(
      actions,
      Arr.map(({ name }) => name),
    ),
  };
};

/** @internal */
export const optionsMatching = (part: FoundPart, text: string): readonly AgentOption[] => {
  const words = wordsOf(text);
  return pipe(
    optionsOf(part),
    Arr.filter(({ label = "", value, group = "" }) =>
      hasWords(`${value} ${label} ${group}`, words),
    ),
  );
};

/**
 * @hime5 dorvelin.operate-screen.kinds
 * @stability experimental
 */
export type AgentKinds = Readonly<Record<string, readonly AgentAction[]>>;

/** @internal */
export const kindsOf = (parts: readonly FoundPart[]): AgentKinds =>
  Rec.fromEntries(
    pipe(
      parts,
      Arr.map(({ description }): readonly [string, readonly AgentAction[]] => [
        description.kind,
        description.actions,
      ]),
    ),
  );
