import { Array as Arr, Option, Record as Rec, pipe } from "effect";

import { confirmOf } from "#/agent-marks/index.ts";
import type { AgentAction, AgentFace } from "#/describe-part/index.ts";

import { errorOf } from "./name.ts";
import { REDACTED, isUndrawn, optionsOf, valueShown } from "./options.ts";
import type { AgentOptionView } from "./options.ts";
import { hasWords, wordsOf } from "./parts.ts";
import type { FoundPart } from "./parts.ts";

/** @hime5 dorvelin.operate-screen.options-in-list */
const OPTIONS_IN_LIST = 20;

/**
 * @hime5 dorvelin.operate-screen.part-view
 * @stability experimental
 */
export interface AgentPartView extends Omit<AgentFace, "secret" | "more" | "options"> {
  readonly ref: string;
  readonly kind: string;
  readonly name: string;
  readonly options?: readonly AgentOptionView[] | undefined;
  readonly optionCount?: number | undefined;
  readonly moreOptions?: boolean | undefined;
  readonly error?: string | undefined;
  readonly hidden?: boolean | undefined;
  readonly needsPerson?: string | undefined;
  readonly actions: readonly string[];
}

const flagged = (flag: boolean | undefined): boolean | undefined =>
  pipe(Option.fromUndefinedOr(flag), Option.filter(Boolean), Option.getOrUndefined);

const shownOptions = (part: FoundPart): Partial<AgentPartView> => {
  if (!part.secret && isUndrawn(part)) {
    return { moreOptions: true };
  }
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
    value: valueShown(part),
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
export const optionsMatching = (part: FoundPart, text: string): readonly AgentOptionView[] => {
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
