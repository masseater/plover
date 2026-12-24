import { Clock, Effect, Option, pipe, Array as Arr, Equal } from "effect";

import type { AgentAction } from "#/describe-part/index.ts";

import { viewOf } from "./look.ts";
import { optionsOf, plain } from "./options.ts";
import type { FoundPart } from "./parts.ts";
import type { AgentOutcome, AgentStepReport } from "./report.ts";
import type { Screen } from "./screen.ts";

/** @hime5 dorvelin.operate-screen.waits */
const WAIT_MILLIS = 16;

/** @hime5 dorvelin.operate-screen.patience */
const PATIENCE = { sent: 500, set: 2000, busy: 10_000 } as const;

/**
 * @hime5 dorvelin.operate-screen.settled
 * @internal
 */
export interface Settling {
  readonly part: FoundPart;
  readonly action: AgentAction;
  readonly value: unknown;
}

/** @internal */
export const same = (one: unknown, other: unknown): boolean =>
  Equal.equals(plain(one), plain(other));

const reached = (screen: Screen, part: FoundPart): Option.Option<FoundPart> =>
  pipe(
    screen.parts(),
    Arr.findFirst(({ ref }) => ref === part.ref),
  );

const faceOf = (part: FoundPart): unknown => {
  const { value, open, text, disabled, busy } = part.description.face;
  return [plain(value), open, text, plain(optionsOf(part)), disabled, busy];
};

const isBusy = ({ description }: FoundPart): boolean => description.face.busy === true;

const outcomeIn = (
  now: FoundPart,
  { part, action, value }: Settling,
): Option.Option<AgentOutcome> => {
  const { value: shown } = now.description.face;
  if (action.sets && same(shown, value)) {
    return Option.some("done");
  }
  if (isBusy(now) || same(faceOf(now), faceOf(part))) {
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
      outcome: "unchanged",
      reason:
        "the app received the request and still shows the old value: it refused the change or is still working on it, so look again before you repeat it",
      now,
    };
  }
  return { part: part.ref, outcome: "sent", reason: "the app received the request", now };
};

const patienceFor = (screen: Screen, { part, action }: Settling): number => {
  if (pipe(reached(screen, part), Option.exists(isBusy))) {
    return PATIENCE.busy;
  }
  if (action.sets && !part.secret) {
    return PATIENCE.set;
  }
  return PATIENCE.sent;
};

/** @internal */
export const settled = (screen: Screen, settling: Settling): Effect.Effect<AgentStepReport> =>
  Effect.gen(function* settle() {
    const started = yield* Clock.currentTimeMillis;
    const waiting = { report: settledIn(screen, settling) };
    while (Option.isNone(waiting.report)) {
      const now = yield* Clock.currentTimeMillis;
      if (now - started >= patienceFor(screen, settling)) {
        return unsettled(screen, settling);
      }
      yield* Effect.sleep(WAIT_MILLIS);
      waiting.report = settledIn(screen, settling);
    }
    return waiting.report.value;
  });
