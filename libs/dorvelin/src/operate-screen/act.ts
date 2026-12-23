import {
  Array as Arr,
  Effect,
  Equal,
  Option,
  Predicate,
  Schema,
  String as Str,
  pipe,
} from "effect";

import type { AgentAction, AgentAsk, AgentOption, Reply } from "#/describe-part/index.ts";
import { ONE, ZERO } from "#/numbers.ts";

import { optionsOf, plain, viewOf } from "./look.ts";
import { confirmOf } from "./marks.ts";
import { folded } from "./name.ts";
import { asked } from "./parts.ts";
import type { FoundPart } from "./parts.ts";
import { isSuccess } from "./report.ts";
import type { AgentOutcome, AgentPermission, AgentStepReport } from "./report.ts";
import type { Screen } from "./screen.ts";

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

/** @hime5 dorvelin.operate-screen.waits */
const WAIT_MILLIS = 16;

/** @hime5 dorvelin.operate-screen.turns */
const WAIT_TURNS = 30;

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

const same = (one: unknown, other: unknown): boolean => Equal.equals(plain(one), plain(other));

const matches = (value: unknown, expected: unknown): boolean =>
  same(value, expected) ||
  (Predicate.isString(value) && Predicate.isString(expected) && folded(value) === folded(expected));

const reached = (screen: Screen, part: FoundPart): Option.Option<FoundPart> =>
  pipe(
    screen.parts(),
    Arr.findFirst(({ ref }) => ref === part.ref),
  );

/** @hime5 dorvelin.operate-screen.settled */
interface Settling {
  readonly part: FoundPart;
  readonly action: AgentAction;
  readonly value: unknown;
}

const faceOf = (part: FoundPart): unknown => {
  const { value, open, text, options, disabled, busy } = part.description.face;
  return [plain(value), open, text, plain(options), disabled, busy];
};

const outcomeIn = (
  now: FoundPart,
  { part, action, value }: Settling,
): Option.Option<AgentOutcome> => {
  const { value: shown } = now.description.face;
  if (action.sets && same(shown, value)) {
    return Option.some("done");
  }
  if (same(faceOf(now), faceOf(part))) {
    return Option.none();
  }
  if (action.sets && !same(shown, part.description.face.value)) {
    return Option.some("adjusted");
  }
  return Option.some("done");
};

const settledIn = (screen: Screen, settling: Settling): Option.Option<AgentStepReport> => {
  const { ref } = settling.part;
  return Option.match(reached(screen, settling.part), {
    onNone: () => Option.some({ part: ref, outcome: "done" as const }),
    onSome: (now) =>
      pipe(
        outcomeIn(now, settling),
        Option.map((outcome) => ({ part: ref, outcome, now: viewOf(now) })),
      ),
  });
};

const unsettled = (screen: Screen, { part, action }: Settling): AgentStepReport => {
  const now = pipe(reached(screen, part), Option.map(viewOf), Option.getOrUndefined);
  if (action.sets && !part.secret) {
    return {
      part: part.ref,
      outcome: "refused",
      reason: "the app received the request and kept the value as it was",
      now,
    };
  }
  return { part: part.ref, outcome: "sent", reason: "the app received the request", now };
};

const settled = (screen: Screen, settling: Settling): Effect.Effect<AgentStepReport> =>
  Effect.gen(function* settle() {
    for (const turn of Arr.range(ZERO, WAIT_TURNS)) {
      yield* Effect.sleep(Math.min(turn, ONE) * WAIT_MILLIS);
      const report = settledIn(screen, settling);
      if (Option.isSome(report)) {
        return report.value;
      }
    }
    return unsettled(screen, settling);
  });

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
  const permission: AgentPermission = {
    part: viewOf(part),
    action: ask.action,
    value: ask.value,
    confirm: pipe(confirmOf(part.element), Option.getOrUndefined),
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
  if (matches(part.description.face.value, valueFor(part, expected))) {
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
    onNone: () => {
      const action = pipe(
        actionOf(part, step),
        Option.map(({ name }) => name),
        Option.getOrElse(() => step.action ?? ""),
      );
      return performed(screen, part, { action, value: valueFor(part, step.value) });
    },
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
      onNone: () => report,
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

/** @internal */
export const placesOf = (path: string): Arr.NonEmptyReadonlyArray<string> =>
  pipe(path, Str.split(">"), Arr.map(Str.trim));
