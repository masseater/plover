import { Array as Arr, Option, Record as Rec, pipe } from "effect";
import { Visitor } from "vite/rolldown/utils";
import type { ESTree } from "vite/rolldown/utils";

import type { Finding, Gate } from "./source-gate.ts";

/** @hime5 plover.determinism.global-names */
const GLOBAL_NAMES: ReadonlySet<string> = new Set(["globalThis", "self", "window"]);

/**
 * @hime5 plover.determinism.replacement
 * @internal
 */
export interface Replacement {
  readonly problem: string;
  readonly fix: string;
}

/** @hime5 plover.determinism.members */
const MEMBERS: Readonly<Record<string, Readonly<Record<string, Replacement>>>> = {
  Date: {
    now: {
      problem: "Date.now reads the wall clock, so a test cannot set the time it sees.",
      fix: "Read the time with Clock.currentTimeMillis or DateTime.now, which TestClock controls.",
    },
  },
  Math: {
    random: {
      problem: "Math.random draws numbers no seed reproduces.",
      fix: "Draw them with Random.next or Random.nextIntBetween, which a seeded Random layer replays.",
    },
  },
  crypto: {
    randomUUID: {
      problem: "crypto.randomUUID makes ids no seed reproduces.",
      fix: "Make ids with uuidV4 of SecureRandom from effect/crypto/SecureRandom, which a test replaces with SecureRandom.make over seeded bytes.",
    },
  },
};

/** @hime5 plover.determinism.calls */
const CALLS: Readonly<Record<string, Replacement>> = {
  fetch: {
    problem: "The global fetch bypasses the HttpClient that tests replace and that plover traces.",
    fix: "Call HttpClient.HttpClient from effect/http, or safeHttpClient from @r_masseater/plover/security.",
  },
  setTimeout: {
    problem: "setTimeout waits on the real clock, so a test cannot move time past it.",
    fix: "Wait with Effect.sleep or a Schedule, which TestClock advances.",
  },
  setInterval: {
    problem: "setInterval ticks on the real clock, so a test cannot move time past it.",
    fix: "Repeat with Effect.repeat and Schedule.spaced, which TestClock advances.",
  },
};

/** @hime5 plover.determinism.new-date */
const NEW_DATE: Replacement = {
  problem:
    "new Date() without arguments reads the wall clock, so a test cannot set the time it sees.",
  fix: "Read the time with DateTime.now, or pass the instant to new Date.",
};

const nameOf = (node: ESTree.Expression | ESTree.Super): Option.Option<string> => {
  if (node.type === "Identifier") {
    return Option.some(node.name);
  }
  if (
    node.type === "MemberExpression" &&
    !node.computed &&
    node.object.type === "Identifier" &&
    GLOBAL_NAMES.has(node.object.name) &&
    node.property.type === "Identifier"
  ) {
    return Option.some(node.property.name);
  }
  return Option.none();
};

const propertyOf = (node: ESTree.MemberExpression): Option.Option<string> => {
  if (!node.computed && node.property.type === "Identifier") {
    return Option.some(node.property.name);
  }
  if (node.property.type === "Literal" && typeof node.property.value === "string") {
    return Option.some(node.property.value);
  }
  return Option.none();
};

const findingOf =
  (at: number) =>
  ({ problem, fix }: Replacement): Finding => ({
    invariantId: "plover/determinism",
    at,
    problem,
    fix,
  });

const memberUse = (node: ESTree.MemberExpression): Option.Option<Finding> =>
  pipe(
    Option.all({ owner: nameOf(node.object), member: propertyOf(node) }),
    Option.flatMap(({ owner, member }) =>
      pipe(
        Rec.get(MEMBERS, owner),
        Option.flatMap((members) => Rec.get(members, member)),
      ),
    ),
    Option.map(findingOf(node.start)),
  );

const callUse = (node: ESTree.CallExpression): Option.Option<Finding> =>
  pipe(
    nameOf(node.callee),
    Option.flatMap((name) => Rec.get(CALLS, name)),
    Option.map(findingOf(node.start)),
  );

const dateUse = (node: ESTree.NewExpression): Option.Option<Finding> =>
  pipe(
    nameOf(node.callee),
    Option.filter((name) => name === "Date" && Arr.isReadonlyArrayEmpty(node.arguments)),
    Option.map(() => findingOf(node.start)(NEW_DATE)),
  );

/** @internal */
export const determinismFindings = (program: ESTree.Program): readonly Finding[] => {
  const found: Finding[] = [];
  const keep = (finding: Option.Option<Finding>): void => {
    found.push(...Option.toArray(finding));
  };
  new Visitor({
    MemberExpression: (node): void => {
      keep(memberUse(node));
    },
    CallExpression: (node): void => {
      keep(callUse(node));
    },
    NewExpression: (node): void => {
      keep(dateUse(node));
    },
  }).visit(program);
  return found;
};

/**
 * @hime5 plover.determinism.determinism-gate
 * @internal
 */
export const determinismGate: Gate = {
  name: "plover:determinism",
  contract:
    "App code reads time, randomness, the network and timers only through Clock, Random, HttpClient and Schedule, so a seed replays every run.",
  reach: "app",
  servers: true,
  findings: determinismFindings,
};
