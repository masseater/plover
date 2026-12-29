import { Array as Arr, Option, Result, Schema, pipe } from "effect";

import { spokenName } from "#/agent-marks/index.ts";
import { OPTION_ATTRIBUTE, itemNamed, itemsIn } from "#/describe-part/index.ts";
import type { AgentDoor, AgentOption } from "#/describe-part/index.ts";

/**
 * @hime5 dorvelin.describe-choices.choice
 * @internal
 */
export interface Choice {
  readonly value: string;
  readonly disabled?: boolean | undefined;
}

/**
 * @hime5 dorvelin.describe-choices.one-or-many
 * @internal
 */
export const OneOrMany = Schema.Union([Schema.String, Schema.Array(Schema.String)]);

/** @internal */
export const choiceIn = <Made>(
  choices: readonly Choice[],
  value: string,
  made: (value: string) => Made,
): Result.Result<Made, string> =>
  pipe(
    choices,
    Arr.findFirst((choice) => choice.value === value),
    Result.fromOption(() => `no option ${value}`),
    Result.flatMap((choice) => {
      if (choice.disabled === true) {
        return Result.fail(`the option ${value} is disabled`);
      }
      return Result.succeed(made(value));
    }),
  );

/**
 * @hime5 dorvelin.describe-choices.change
 * @internal
 */
export interface Change {
  readonly held: readonly string[];
  readonly wanted: readonly string[];
}

/** @internal */
export const choicesIn = <Made>(
  choices: readonly Choice[],
  { held, wanted }: Change,
  made: (values: readonly string[]) => Made,
): Result.Result<Made, string> =>
  pipe(
    wanted,
    Arr.difference(held),
    Arr.map((value) => choiceIn(choices, value, () => value)),
    Result.all,
    Result.map(() => made(wanted)),
  );

const lockedIn = (choices: readonly Choice[], values: readonly string[]): Option.Option<Choice> =>
  pipe(
    choices,
    Arr.findFirst(({ value, disabled }) => disabled === true && Arr.contains(values, value)),
  );

/** @internal */
export const togglesIn = <Made>(
  choices: readonly Choice[],
  change: Change,
  made: (values: readonly string[]) => Made,
): Result.Result<Made, string> => {
  const dropped = pipe(change.held, Arr.difference(change.wanted));
  return Option.match(lockedIn(choices, dropped), {
    onNone: () => choicesIn(choices, change, made),
    onSome: ({ value }) => Result.fail(`the option ${value} is disabled`),
  });
};

/** @hime5 dorvelin.describe-choices.locked */
const LOCKED = ":disabled,[aria-disabled=true],[aria-readonly=true]";

/** @internal */
export const shownIn = (element: Element, part: string): readonly AgentOption[] =>
  pipe(
    itemsIn(element, part),
    Arr.map((item) => ({
      value: item.getAttribute(OPTION_ATTRIBUTE) ?? "",
      label: spokenName(item),
      disabled: item.matches(LOCKED),
    })),
  );

const labelIn = (element: Element, part: string, value: string): string =>
  pipe(
    itemNamed(element, part, value),
    Option.map(spokenName),
    Option.getOrElse(() => value),
  );

/** @internal */
export const doorsBetween = (
  element: Element,
  part: string,
  { shown, closed }: Readonly<{ shown: string | null; closed: readonly string[] }>,
): readonly AgentDoor[] =>
  pipe(
    closed,
    Arr.map((value) => ({
      label: labelIn(element, part, value),
      open: { action: "set", value },
      close: { action: "set", value: shown ?? value },
    })),
  );

/** @internal */
export const clicked = (
  element: Element,
  part: string,
  value: string,
): Result.Result<unknown, string> =>
  pipe(
    itemNamed(element, part, value),
    Result.fromOption(() => `no item ${value}`),
    Result.map((item) => {
      item.click();
      return item;
    }),
  );
