import { Array as Arr, Boolean as Bool, Effect, Option, Predicate, Schema, pipe } from "effect";

import type { AgentAction, AgentAsk, AgentOption, Reply } from "#/describe-part/index.ts";

import { viewOf } from "./look.ts";
import { folded } from "./name.ts";
import { keptBack, optionsOf, questionFor, valueShown } from "./options.ts";
import { asked } from "./parts.ts";
import type { FoundPart } from "./parts.ts";
import { isSuccess } from "./report.ts";
import type { AgentOutcome, AgentPermission, AgentStepReport } from "./report.ts";
import type { Screen } from "./screen.ts";
import { same, settled } from "./settle.ts";
import type { Settling } from "./settle.ts";

/**
 * @hime5 dorvelin.operate-screen.step
 * @stability experimental
 */
export const AgentStep = Schema.Struct({
  part: Schema.String,
  action: Schema.optional(Schema.String),
  value: Schema.optional(Schema.Unknown),
  expect: Schema.optional(Schema.Unknown),
});

const named = (options: readonly AgentOption[], wanted: string): string => {
  if (
    pipe(
      options,
      Arr.some(({ value }) => value === wanted),
    )
  ) {
    return wanted;
  }
  return pipe(
    options,
    Arr.findFirst(({ label = "" }) => folded(label) === folded(wanted)),
    Option.map(({ value }) => value),
    Option.getOrElse(() => wanted),
  );
};

const valueFor = (part: FoundPart, value: unknown): unknown => {
  const options = optionsOf(part);
  if (Predicate.isString(value)) {
    return named(options, value);
  }
  if (Arr.isArray(value)) {
    return pipe(
      value,
      Arr.map((item) => valueFor(part, item)),
    );
  }
  return value;
};

const actionOf = (part: FoundPart, step: typeof AgentStep.Type): Option.Option<AgentAction> => {
  const { actions } = part.description;
  if (Predicate.isUndefined(step.action)) {
    return Arr.head(actions);
  }
  return pipe(
    actions,
    Arr.findFirst(({ name }) => name === step.action),
  );
};

const matches = (value: unknown, expected: unknown): boolean =>
  same(value, expected) ||
  (Predicate.isString(value) && Predicate.isString(expected) && folded(value) === folded(expected));

const confirmedBy = (
  screen: Screen,
  permission: AgentPermission,
): Effect.Effect<Option.Option<AgentStepReport>> => {
  const { confirm, part } = permission;
  if (Predicate.isUndefined(confirm)) {
    return Effect.succeedNone;
  }
  return pipe(
    screen.confirm(permission),
    Effect.map((confirmed) => {
      if (confirmed) {
        return Option.none();
      }
      return Option.some({ part: part.ref, outcome: "needs-person" as const, reason: confirm });
    }),
  );
};

const permitted = (
  screen: Screen,
  part: FoundPart,
  ask: AgentAsk,
): Effect.Effect<Option.Option<AgentStepReport>> => {
  const kept = keptBack(part, ask);
  if (Option.isSome(kept)) {
    return Effect.succeedSome({ part: part.ref, ...kept.value });
  }
  const permission: AgentPermission = {
    part: viewOf(part),
    action: ask.action,
    value: ask.value,
    confirm: pipe(questionFor(part, ask), Option.getOrUndefined),
  };
  return pipe(
    screen.allow(permission),
    Effect.flatMap((allowed) => {
      if (allowed) {
        return confirmedBy(screen, permission);
      }
      const reason = "the app does not allow this";
      return Effect.succeedSome({ part: part.ref, outcome: "denied" as const, reason });
    }),
  );
};

const replied = (
  screen: Screen,
  settling: Settling,
  reply: Option.Option<Reply>,
): Effect.Effect<AgentStepReport> => {
  const { ref } = settling.part;
  const refused = (outcome: AgentOutcome, reason: string): Effect.Effect<AgentStepReport> =>
    Effect.succeed({ part: ref, outcome, reason, now: viewOf(settling.part) });
  return Option.match(reply, {
    onNone: () => refused("not-found", "the part left the screen"),
    onSome: (answer) => {
      if (answer.tag === "invalid") {
        return refused("invalid", answer.reason);
      }
      if (answer.tag === "unheard") {
        return refused("refused", "the app does not handle this request");
      }
      return settled(screen, settling);
    },
  });
};

/** @internal */
export const performed = (
  screen: Screen,
  part: FoundPart,
  ask: AgentAsk,
): Effect.Effect<AgentStepReport> =>
  Effect.gen(function* perform() {
    const refusal = yield* permitted(screen, part, ask);
    if (Option.isSome(refusal)) {
      return refusal.value;
    }
    const action = actionOf(part, { part: part.ref, action: ask.action });
    if (Option.isNone(action)) {
      const names = pipe(
        part.description.actions,
        Arr.map(({ name }) => name),
        Arr.join(", "),
      );
      return { part: part.ref, outcome: "invalid", reason: `${part.ref} can ${names}` };
    }
    const reply = asked(part.element, part.description.kind, Option.some(ask));
    return yield* replied(screen, { part, action: action.value, value: ask.value }, reply);
  });

const blockedBy = (part: FoundPart): Option.Option<string> => {
  const { disabled, readOnly, busy } = part.description.face;
  if (disabled === true) {
    return Option.some("the part is disabled");
  }
  if (readOnly === true) {
    return Option.some("the part is read-only");
  }
  if (busy === true) {
    return Option.some("the part is busy");
  }
  return Option.none();
};

const checked = (part: FoundPart, expected: unknown): AgentStepReport => {
  const now = viewOf(part);
  if (part.secret) {
    return { part: part.ref, outcome: "unmatched", reason: "the value is secret", now };
  }
  if (matches(valueShown(part), valueFor(part, expected))) {
    return { part: part.ref, outcome: "matched", now };
  }
  return { part: part.ref, outcome: "unmatched", reason: "the value differs", now };
};

const acted = (
  screen: Screen,
  part: FoundPart,
  step: typeof AgentStep.Type,
): Effect.Effect<AgentStepReport> =>
  Option.match(blockedBy(part), {
    onSome: (reason) =>
      Effect.succeed({ part: part.ref, outcome: "refused" as const, reason, now: viewOf(part) }),
    onNone: () =>
      Option.match(actionOf(part, step), {
        onNone: () => performed(screen, part, { action: step.action ?? "", value: step.value }),
        onSome: ({ name: action, writes }) => {
          const value = Bool.match(writes, {
            onTrue: () => step.value,
            onFalse: () => valueFor(part, step.value),
          });
          return performed(screen, part, { action, value });
        },
      }),
  });

const isCheck = (step: typeof AgentStep.Type): boolean =>
  Predicate.isUndefined(step.action) && Predicate.isUndefined(step.value);

const expecting = (
  screen: Screen,
  report: AgentStepReport,
  step: typeof AgentStep.Type,
): AgentStepReport => {
  if (!isSuccess(report) || Predicate.isUndefined(step.expect)) {
    return report;
  }
  return pipe(
    screen.parts(),
    Arr.findFirst(({ ref }) => ref === report.part),
    Option.match({
      onNone: () => ({
        part: report.part,
        outcome: "not-found" as const,
        reason: "the part left the screen before its value could be checked",
      }),
      onSome: (part) => {
        const check = checked(part, step.expect);
        if (isSuccess(check)) {
          return report;
        }
        return check;
      },
    }),
  );
};

/** @internal */
export const stepped = (
  screen: Screen,
  part: FoundPart,
  step: typeof AgentStep.Type,
): Effect.Effect<AgentStepReport> => {
  if (isCheck(step) && Predicate.isNotUndefined(step.expect)) {
    return Effect.succeed(checked(part, step.expect));
  }
  return Effect.map(acted(screen, part, step), (report) => expecting(screen, report, step));
};
