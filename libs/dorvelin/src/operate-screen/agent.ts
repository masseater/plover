import { Array as Arr, Effect, Predicate, Queue, Result, Schema, Stream, pipe } from "effect";

import { heardBy } from "#/describe-part/index.ts";
import type { AgentChange } from "#/describe-part/index.ts";
import { NO_AMOUNT, START_INDEX } from "#/numbers.ts";

import { AgentStep } from "./act.ts";
import { foundPart, located, shownPart } from "./find.ts";
import { kindsOf, optionsMatching, viewOf } from "./look.ts";
import type { AgentKinds, AgentPartView } from "./look.ts";
import { steppedInside } from "./open-first.ts";
import { hasWords, makeRefs, partsIn, wordsOf } from "./parts.ts";
import type { FoundPart } from "./parts.ts";
import { isSuccess } from "./report.ts";
import type { AgentPermission, AgentStepReport } from "./report.ts";
import type { Screen } from "./screen.ts";

/** @hime5 dorvelin.operate-screen.parts-in-list */
const PARTS_IN_LIST = 100;

/** @hime5 dorvelin.operate-screen.options-in-page */
const OPTIONS_IN_PAGE = 50;

/**
 * @hime5 dorvelin.operate-screen.act-input
 * @stability experimental
 */
export const AgentActInput = Schema.Struct({ steps: Schema.Array(AgentStep) });

/**
 * @hime5 dorvelin.operate-screen.query-input
 * @stability experimental
 */
export const AgentQueryInput = Schema.Struct({
  text: Schema.optional(Schema.String),
  kind: Schema.optional(Schema.String),
  part: Schema.optional(Schema.String),
  from: Schema.optional(Schema.Finite),
});

/**
 * @hime5 dorvelin.operate-screen.snapshot-input
 * @stability experimental
 */
export const AgentSnapshotInput = Schema.Struct({ from: Schema.optional(Schema.Finite) });

/**
 * @hime5 dorvelin.operate-screen.snapshot
 * @stability experimental
 */
export interface AgentSnapshot {
  readonly parts: readonly AgentPartView[];
  readonly partCount: number;
  readonly kinds: AgentKinds;
}

/**
 * @hime5 dorvelin.operate-screen.query-result
 * @stability experimental
 */
export interface AgentQueryResult extends AgentSnapshot {
  readonly options?: AgentPartView["options"];
  readonly optionCount?: number | undefined;
  readonly reason?: string | undefined;
}

/**
 * @hime5 dorvelin.operate-screen.act-result
 * @stability experimental
 */
export interface AgentActResult {
  readonly ok: boolean;
  readonly steps: readonly AgentStepReport[];
  readonly appeared: readonly AgentPartView[];
  readonly left: readonly string[];
}

/**
 * @hime5 dorvelin.operate-screen.agent
 * @stability experimental
 */
export interface Agent {
  readonly snapshot: (input?: typeof AgentSnapshotInput.Type) => Effect.Effect<AgentSnapshot>;
  readonly query: (input: typeof AgentQueryInput.Type) => Effect.Effect<AgentQueryResult>;
  readonly act: (input: typeof AgentActInput.Type) => Effect.Effect<AgentActResult>;
  readonly changes: Stream.Stream<AgentChange>;
}

/**
 * @hime5 dorvelin.operate-screen.agent-options
 * @stability experimental
 */
export interface AgentOptions {
  readonly root?: ParentNode | undefined;
  readonly allow?: ((permission: AgentPermission) => Effect.Effect<boolean>) | undefined;
  readonly confirm?: ((permission: AgentPermission) => Effect.Effect<boolean>) | undefined;
}

const listed = (found: readonly FoundPart[], from: number): AgentSnapshot => {
  const page = pipe(found, Arr.drop(from), Arr.take(PARTS_IN_LIST));
  return {
    parts: pipe(page, Arr.map(viewOf)),
    partCount: Arr.length(found),
    kinds: kindsOf(page),
  };
};

const seenFor = (
  screen: Screen,
  { text = "", kind }: typeof AgentQueryInput.Type,
): readonly FoundPart[] => {
  const words = wordsOf(text);
  return pipe(
    screen.parts(),
    Arr.filter(({ description }) => description.kind === (kind ?? description.kind)),
    Arr.filter(
      (part) =>
        hasWords(`${part.ref} ${part.name}`, words) ||
        (!part.secret && Arr.isReadonlyArrayNonEmpty(optionsMatching(part, text))),
    ),
  );
};

const optionsIn = (
  part: FoundPart,
  { text = "", from = START_INDEX }: typeof AgentQueryInput.Type,
): AgentQueryResult => {
  const base = listed([part], NO_AMOUNT);
  if (part.secret) {
    return { ...base, reason: "the options are secret" };
  }
  const options = optionsMatching(part, text);
  return {
    ...base,
    options: pipe(options, Arr.drop(from), Arr.take(OPTIONS_IN_PAGE)),
    optionCount: Arr.length(options),
  };
};

const queried = (screen: Screen, input: typeof AgentQueryInput.Type): AgentQueryResult => {
  const { part, from = START_INDEX } = input;
  if (Predicate.isUndefined(part)) {
    return listed(seenFor(screen, input), from);
  }
  return pipe(
    shownPart(screen, part),
    Result.match({
      onFailure: ({ reason }) => ({ ...listed(located(screen, part), NO_AMOUNT), reason }),
      onSuccess: (found) => optionsIn(found, input),
    }),
  );
};

const taken = (screen: Screen, step: typeof AgentStep.Type): Effect.Effect<AgentStepReport> =>
  Effect.flatMap(
    foundPart(screen, step.part),
    Result.match({
      onFailure: (report) => Effect.succeed(report),
      onSuccess: (part) => steppedInside(screen, part, step),
    }),
  );

const stepsTaken = Effect.fnUntraced(function* stepsTaken(
  screen: Screen,
  steps: readonly (typeof AgentStep.Type)[],
): Effect.fn.Return<readonly AgentStepReport[]> {
  const reports: AgentStepReport[] = [];
  for (const step of steps) {
    const report = yield* taken(screen, step);
    reports.push(report);
    if (!isSuccess(report)) {
      return reports;
    }
  }
  return reports;
});

const refsOf = (parts: readonly FoundPart[]): readonly string[] =>
  pipe(
    parts,
    Arr.map(({ ref }) => ref),
  );

const performedAll = Effect.fnUntraced(function* performedAll(
  screen: Screen,
  { steps }: typeof AgentActInput.Type,
): Effect.fn.Return<AgentActResult> {
  const before = refsOf(screen.parts());
  const reports = yield* stepsTaken(screen, steps);
  const after = screen.parts();
  return {
    ok: pipe(reports, Arr.every(isSuccess)),
    steps: reports,
    appeared: pipe(
      after,
      Arr.filter(({ ref }) => !pipe(before, Arr.contains(ref))),
      Arr.take(PARTS_IN_LIST),
      Arr.map(viewOf),
    ),
    left: pipe(before, Arr.difference(refsOf(after))),
  };
});

/** @hime5 dorvelin.operate-screen.changes */
const changes: Stream.Stream<AgentChange> = Stream.callback((queue) =>
  Effect.acquireRelease(
    Effect.sync(() =>
      heardBy((change) => {
        Queue.offerUnsafe(queue, change);
      }),
    ),
    (stop) => Effect.sync(stop),
  ),
);

/** @stability experimental */
export const makeAgent = (options: AgentOptions = {}): Agent => {
  const refs = makeRefs();
  const screen = Effect.sync((): Screen => {
    const root = options.root ?? globalThis.document;
    return {
      root,
      parts: () => partsIn(root, refs),
      allow: options.allow ?? ((): Effect.Effect<boolean> => Effect.succeed(true)),
      confirm: options.confirm ?? ((): Effect.Effect<boolean> => Effect.succeed(false)),
    };
  });
  return {
    snapshot: ({ from = START_INDEX } = {}) =>
      pipe(
        screen,
        Effect.map(({ parts }) => listed(parts(), from)),
      ),
    query: (input) =>
      pipe(
        screen,
        Effect.map((shown) => queried(shown, input)),
      ),
    act: (input) =>
      pipe(
        screen,
        Effect.flatMap((shown) => performedAll(shown, input)),
      ),
    changes,
  };
};
