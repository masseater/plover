import { traceMapOf } from "@r_masseater/plover/sourcemaps";
import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import { Array as Arr, Number as Num, Option, Order, Record as Rec, Result, pipe } from "effect";
import { array, boolean, constantFrom, integer, record } from "fast-check";

import type { Analysed } from "./analyse.ts";
import { groupAll, issueIdOf } from "./group.ts";
import type { Issue } from "./group.ts";
import type { Suppressed } from "./occurrences.ts";

/** @hime5 cloudflare-logs.issues.group.test.runs */
const RUNS = 100;

/** @hime5 cloudflare-logs.issues.group.test.single-unit */
const SINGLE_UNIT = 1;

/** @hime5 cloudflare-logs.issues.group.test.no-amount */
const NO_AMOUNT = 0;

/** @hime5 cloudflare-logs.issues.group.test.lowest-allowed */
const LOWEST_ALLOWED = 0;

/** @hime5 cloudflare-logs.issues.group.test.start-index */
const START_INDEX = 0;

/** @hime5 cloudflare-logs.issues.group.test.place-step */
const PLACE_STEP = 1;

/** @hime5 cloudflare-logs.issues.group.test.max-items */
const MAX_ITEMS = 8;

/** @hime5 cloudflare-logs.issues.group.test.max-count */
const MAX_COUNT = 5;

/** @hime5 cloudflare-logs.issues.group.test.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [SINGLE_UNIT];

/** @hime5 cloudflare-logs.issues.group.test.keys */
const KEYS: readonly string[] = ["a", "b", "c"];

/** @hime5 cloudflare-logs.issues.group.test.scripts */
const SCRIPTS: readonly string[] = ["web", "api"];

/** @hime5 cloudflare-logs.issues.group.test.fingerprints */
const FINGERPRINTS: readonly string[] = ["", "f1", "f2"];

/** @hime5 cloudflare-logs.issues.group.test.messages */
const MESSAGES: readonly string[] = ["x is undefined", "y is null\nbody"];

/** @hime5 cloudflare-logs.issues.group.test.logged-error */
interface LoggedError {
  readonly key: string;
  readonly script: string;
  readonly fingerprint: string;
  readonly probe: boolean;
  readonly message: string;
  readonly time: number;
}

/** @hime5 cloudflare-logs.issues.group.test.plan */
interface Plan {
  readonly items: readonly LoggedError[];
  readonly suppressed: readonly Suppressed[];
}

/** @hime5 cloudflare-logs.issues.group.test.shown */
interface Shown {
  readonly id: string;
  readonly count: number;
  readonly occurrences: number;
  readonly suppressed: number;
  readonly first: number;
  readonly last: number;
}

const groupKey = (item: LoggedError): string => `${item.script}\n${item.key}`;

const fingerprintKey = (script: string, fingerprint: string): string => `${script}\n${fingerprint}`;

const fingerprintsOf = (items: readonly LoggedError[]): readonly string[] =>
  pipe(
    items,
    Arr.filter(({ fingerprint }) => fingerprint !== ""),
    Arr.map(({ script, fingerprint }) => fingerprintKey(script, fingerprint)),
  );

const suppressedSum = (
  suppressed: readonly Suppressed[],
  keys: readonly string[],
  inside: boolean,
): number =>
  pipe(
    suppressed,
    Arr.filter(
      (entry) => Arr.contains(keys, fingerprintKey(entry.scriptName, entry.fingerprint)) === inside,
    ),
    Arr.map(({ count }) => count),
    Num.sumAll,
  );

const expectedIssues = (plan: Plan): readonly Shown[] => {
  const issues = pipe(
    plan.items,
    Arr.filter(({ probe }: LoggedError) => !probe),
  );
  const keys = pipe(issues, Arr.map(groupKey), Arr.dedupe);
  const shown = pipe(
    keys,
    Arr.map((key: string): Shown => {
      const group = pipe(
        issues,
        Arr.filter((item: LoggedError) => groupKey(item) === key),
      );
      const added = suppressedSum(plan.suppressed, fingerprintsOf(group), true);
      const times = pipe(
        group,
        Arr.map(({ time }: LoggedError) => time),
      );
      return {
        id: key,
        count: group.length + added,
        occurrences: group.length,
        suppressed: added,
        first: pipe(
          times,
          Arr.match({ onEmpty: () => NO_AMOUNT, onNonEmpty: Arr.min(Order.Number) }),
        ),
        last: pipe(
          times,
          Arr.match({ onEmpty: () => NO_AMOUNT, onNonEmpty: Arr.max(Order.Number) }),
        ),
      };
    }),
  );
  return Arr.sort(
    shown,
    Order.mapInput(Order.String, ({ id }: Shown) => id),
  );
};

const analysedOf = (item: LoggedError, index: number): Analysed => ({
  occurrence: {
    id: String(index),
    eventId: String(index),
    time: item.time,
    scriptName: item.script,
    versionId: Option.none(),
    side: "browser",
    type: "TypeError",
    message: item.message,
    stacktrace: "",
    fingerprint: Option.liftPredicate(item.fingerprint, (found) => found !== ""),
  },
  traced: [],
  probe: item.probe,
  key: groupKey(item),
  place: Option.none(),
});

const shownOf = (issue: Issue): Shown => ({
  id: issue.id,
  count: issue.count,
  occurrences: issue.occurrences,
  suppressed: issue.suppressed,
  first: issue.first,
  last: issue.last,
});

const observedAt = (observations: readonly Observation[], checkpoint: string): unknown => {
  for (const entry of observations) {
    if (entry.checkpoint === checkpoint) {
      return entry.value;
    }
  }
  return { missingCheckpoint: checkpoint };
};

/** @hime5 cloudflare-logs.issues.group.test.field-check */
interface FieldCheck {
  readonly observations: readonly Observation[];
  readonly checkpoint: string;
  readonly law: string;
  readonly expected: unknown;
}

const checkField = ({ observations, checkpoint, law, expected }: FieldCheck): Verdict =>
  differs(checkpoint, law, observedAt(observations, checkpoint), expected) ?? pass;

const combineVerdicts = (verdicts: readonly Verdict[]): Verdict => {
  for (const verdict of verdicts) {
    if (verdict.kind === "violation") {
      return verdict;
    }
  }
  return pass;
};

/** @hime5 cloudflare-logs.issues.group.test.item-arb */
const itemArb = record({
  key: constantFrom(...KEYS),
  script: constantFrom(...SCRIPTS),
  fingerprint: constantFrom(...FINGERPRINTS),
  probe: boolean(),
  message: constantFrom(...MESSAGES),
  time: integer({ min: SINGLE_UNIT, max: MAX_ITEMS }),
});

/** @hime5 cloudflare-logs.issues.group.test.suppressed-arb */
const suppressedArb = record({
  scriptName: constantFrom(...SCRIPTS),
  fingerprint: constantFrom(...FINGERPRINTS),
  count: integer({ min: SINGLE_UNIT, max: MAX_COUNT }),
});

/** @hime5 cloudflare-logs.issues.group.test.plan-arb */
const planArb = record({
  items: array(itemArb, { minLength: LOWEST_ALLOWED, maxLength: MAX_ITEMS }),
  suppressed: array(suppressedArb, { minLength: LOWEST_ALLOWED, maxLength: MAX_ITEMS }),
});

oracleProperty({
  id: "cloudflare-logs.issues.group-all",
  owns: ["src/issues/group.ts#groupAll"],
  law: {
    statement:
      "groupAll makes one issue for each key of the occurrences that are not probes, counts its occurrences plus the counts that pages did not send for the fingerprints of the same Worker among them, gives the first and last time, orders the issues by count from the most, keeps the probes apart with their own counts, and sums the counts that no occurrence of the run took.",
    authority: "masseater/masseater.dev#2385, 6. 集計",
    limits:
      "Evaluated on generated occurrences of two Workers with three keys and three fingerprints.",
  },
  histories: { arbitrary: planArb, runs: RUNS, fixedSeeds: FIXED_SEEDS },
  model: (plan) => ({
    issues: expectedIssues(plan),
    probes: pipe(
      plan.items,
      Arr.filter(({ probe }: LoggedError) => probe),
      Arr.length,
    ),
    unmatched: suppressedSum(plan.suppressed, fingerprintsOf(plan.items), false),
    ordered: true,
  }),
  driver: (plan, observe) => {
    const grouped = groupAll({}, pipe(plan.items, Arr.map(analysedOf)), plan.suppressed);
    const counts = pipe(
      grouped.issues,
      Arr.map(({ count }: Issue) => count),
    );
    observe(
      "issues",
      pipe(
        grouped.issues,
        Arr.map(shownOf),
        Arr.map((shown) => ({
          ...shown,
          id: pipe(
            plan.items,
            Arr.findFirst((item: LoggedError) => issueIdOf(groupKey(item)) === shown.id),
            Option.match({ onNone: () => shown.id, onSome: groupKey }),
          ),
        })),
        (shown) =>
          Arr.sort(
            shown,
            Order.mapInput(Order.String, ({ id }: Shown) => id),
          ),
      ),
    );
    observe(
      "probes",
      pipe(
        grouped.probes,
        Arr.map(({ count }) => count),
        Num.sumAll,
      ),
    );
    observe("unmatched", grouped.unmatchedSuppressed);
    observe(
      "ordered",
      pipe(
        counts,
        Arr.every(
          (count: number, index) =>
            index === START_INDEX || count <= (counts[index - PLACE_STEP] ?? count),
        ),
      ),
    );
  },
  check: (_plan, observations, expected) =>
    combineVerdicts([
      checkField({
        observations,
        checkpoint: "issues",
        law: "each key is one issue with its counts",
        expected: expected.issues,
      }),
      checkField({
        observations,
        checkpoint: "probes",
        law: "probes are counted apart",
        expected: expected.probes,
      }),
      checkField({
        observations,
        checkpoint: "unmatched",
        law: "counts no occurrence took are summed",
        expected: expected.unmatched,
      }),
      checkField({
        observations,
        checkpoint: "ordered",
        law: "issues come from the most counted",
        expected: expected.ordered,
      }),
    ]),
});

/** @hime5 cloudflare-logs.issues.group.test.map-id */
const MAP_ID = "map";

/** @hime5 cloudflare-logs.issues.group.test.source-texts */
const SOURCE_TEXTS: Readonly<Record<string, string>> = {
  "node_modules/effect/src/Effect.ts": "runLoop();",
  "libs/plover/src/run.ts": "runPage();",
  "apps/notes/src/page.ts": "openNote();",
};

/** @hime5 cloudflare-logs.issues.group.test.files */
const FILES = Rec.keys(SOURCE_TEXTS);

/** @hime5 cloudflare-logs.issues.group.test.maps */
const MAPS = {
  [MAP_ID]: traceMapOf({
    version: 3,
    names: [],
    mappings: "",
    sources: FILES,
    sourcesContent: Rec.values(SOURCE_TEXTS),
  }),
};

/** @hime5 cloudflare-logs.issues.group.test.outside */
const OUTSIDE = "node_modules/effect/src/Effect.ts";

const tracedAt = (file: string): Analysed["traced"][number] => {
  const frame = { file, line: SINGLE_UNIT, column: SINGLE_UNIT, name: "" };
  return { generated: frame, original: Result.succeed(frame), mapId: Option.some(MAP_ID) };
};

/** @hime5 cloudflare-logs.issues.group.test.placed-plan */
interface PlacedPlan {
  readonly files: readonly string[];
  readonly placed: boolean;
}

/** @hime5 cloudflare-logs.issues.group.test.placed-plan-arb */
const placedPlanArb = record({
  files: array(constantFrom(...FILES), { minLength: LOWEST_ALLOWED, maxLength: MAX_COUNT }),
  placed: boolean(),
});

const placeFileOf = ({ files, placed }: PlacedPlan): Option.Option<string> =>
  pipe(
    files,
    Arr.last,
    Option.filter((file) => placed && file !== OUTSIDE),
  );

const issueWith = (plan: PlacedPlan): readonly Issue[] => {
  const analysed = analysedOf(
    { key: "a", script: "web", fingerprint: "", probe: false, message: "", time: SINGLE_UNIT },
    NO_AMOUNT,
  );
  const place = placeFileOf(plan).pipe(
    Option.map((file) => ({ file, line: SINGLE_UNIT, unresolved: Option.none() })),
  );
  return groupAll(MAPS, [{ ...analysed, place, traced: pipe(plan.files, Arr.map(tracedAt)) }], [])
    .issues;
};

oracleProperty({
  id: "cloudflare-logs.issues.group-all.context",
  owns: ["src/issues/group.ts#groupAll"],
  law: {
    statement:
      "The source shown with an issue is from the file the issue is placed in, or from the first frame outside node_modules when the issue has no place.",
    authority: "masseater/masseater.dev#2385, 6. 集計",
    limits: "Evaluated on generated stacks of an app frame, a framework frame and an effect frame.",
  },
  histories: {
    arbitrary: placedPlanArb,
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (plan: PlacedPlan) => {
    const inside = pipe(
      plan.files,
      Arr.findFirst((file) => file !== OUTSIDE),
    );
    const shown = Option.orElse(placeFileOf(plan), () => inside);
    return pipe(
      Option.toArray(shown),
      Arr.map((file) => `${file}: ${SOURCE_TEXTS[file] ?? ""}`),
    );
  },
  driver: (plan, observe) => {
    observe(
      "context",
      pipe(
        issueWith(plan),
        Arr.map(({ context }) => context),
        Arr.getSomes,
        Arr.map(({ file, lines }) => `${file}: ${Arr.join(lines, "")}`),
      ),
    );
  },
  check: (_plan, observations, expected) =>
    checkField({
      observations,
      checkpoint: "context",
      law: "the source is from the file of the place",
      expected,
    }),
});
