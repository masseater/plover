import { Array as Arr, Option, pipe } from "effect";

/** @hime5 dorvelin.operate-screen.hidden-attribute */
const HIDDEN = "data-agent-hidden";

/** @hime5 dorvelin.operate-screen.secret-attribute */
const SECRET = "data-agent-secret";

/** @hime5 dorvelin.operate-screen.confirm-attribute */
const CONFIRM = "data-agent-confirm";

/** @hime5 dorvelin.operate-screen.secret-fields */
const SECRET_FIELDS =
  "input[type=password],input[autocomplete~=one-time-code],input[autocomplete~=current-password],input[autocomplete~=new-password],input[autocomplete*=cc-]";

/**
 * @hime5 dorvelin.operate-screen.marks
 * @stability experimental
 */
export interface AgentMarks {
  readonly hidden?: boolean | undefined;
  readonly secret?: boolean | undefined;
  readonly confirm?: string | undefined;
}

const present = (shown: boolean | undefined): Option.Option<string> =>
  pipe(
    Option.fromUndefinedOr(shown),
    Option.filter(Boolean),
    Option.map(() => ""),
  );

/** @stability experimental */
export const agentMarks = (
  marks: AgentMarks,
): Readonly<
  Record<"data-agent-hidden" | "data-agent-secret" | "data-agent-confirm", string | undefined>
> => ({
  [HIDDEN]: Option.getOrUndefined(present(marks.hidden)),
  [SECRET]: Option.getOrUndefined(present(marks.secret)),
  [CONFIRM]: marks.confirm,
});

/** @internal */
export const isHidden = (element: Element): boolean =>
  Option.isSome(Option.fromNullOr(element.closest(`[${HIDDEN}]`)));

/** @internal */
export const confirmOf = (element: Element): Option.Option<string> =>
  pipe(
    Option.fromNullOr(element.closest(`[${CONFIRM}]`)),
    Option.flatMap((marked) => Option.fromNullOr(marked.getAttribute(CONFIRM))),
  );

/** @internal */
export const isMarkedSecret = (element: Element): boolean =>
  Option.isSome(Option.fromNullOr(element.closest(`[${SECRET}]`)));

/** @internal */
export const isSecret = (element: Element, isOwner: (field: Element) => boolean): boolean =>
  isMarkedSecret(element) ||
  element.matches(SECRET_FIELDS) ||
  pipe(Arr.fromIterable(element.querySelectorAll(SECRET_FIELDS)), Arr.some(isOwner));

/** @internal */
export const isGuarded = (element: Element): boolean =>
  element.matches(`[${SECRET}],[${HIDDEN}],${SECRET_FIELDS}`);

/** @internal */
export const isUnspoken = (element: Element): boolean =>
  isGuarded(element) || element.matches("[aria-hidden=true],script,style,template");
