import { pathToFileURL } from "node:url";

import { layer } from "@effect/vitest";
import {
  Config,
  Effect,
  Equal,
  Layer,
  Option,
  Predicate,
  Record as Rec,
  Schema,
  pipe,
} from "effect";
import { SelectEvents } from "effect/ui/kit";
import { expect } from "vite-plus/test";

import { agentMarks } from "./agent.ts";
import { valuesIn } from "./index.ts";
import {
  ASKS_NOBODY,
  GUARDS_ALL,
  IGNORES_OPEN,
  STORES_ALL,
  TRUSTS_ALLOW,
} from "./skill-tasks.test.fixture.ts";
import type { GuardSolution, StoreSolution } from "./skill-tasks.test.fixture.ts";

const taggedError = Schema.TaggedError;

class GradeError extends taggedError<GradeError, { readonly brand: unique symbol }>()(
  "GradeError",
  { message: Schema.String },
) {}

const failed = (message: string): GradeError => GradeError.make({ message });

const messageOf = (graded: Effect.Effect<void, GradeError>): Effect.Effect<string> =>
  graded.pipe(
    Effect.as("the wrong solution passed"),
    Effect.catchTag("GradeError", ({ message }) => Effect.succeed(message)),
  );

const exported = (file: string, name: string): Effect.Effect<unknown, GradeError> =>
  Effect.tryPromise({
    try: (): Promise<unknown> => import(pathToFileURL(file).href),
    catch: (cause) => failed(`could not import ${file}: ${String(cause)}`),
  }).pipe(
    Effect.filterOrFail(
      (module): module is Readonly<Record<string, unknown>> => Predicate.hasProperty(module, name),
      () => failed(`${file} must export ${name}`),
    ),
    Effect.map((module) => module[name]),
  );

const gradedCandidate = (
  variable: string,
  name: string,
  grade: (value: unknown) => Effect.Effect<void, GradeError>,
): Effect.Effect<void, GradeError> =>
  Config.option(Config.String(variable)).pipe(
    Effect.orElseSucceed(() => Option.none<string>()),
    Effect.flatMap(
      Option.match({
        onNone: () => Effect.void,
        onSome: (file) => pipe(exported(file, name), Effect.flatMap(grade)),
      }),
    ),
  );

/** @hime5 dorvelin.test.skill-tasks.basket */
const Basket = Schema.Struct({ open: Schema.Boolean, fruits: Schema.Array(Schema.String) });

type State = typeof Basket.Type;

/** @hime5 dorvelin.test.skill-tasks.stored */
type Stored = (state: State, event: SelectEvents) => unknown;

const storedBy =
  ({ storesOpen }: StoreSolution): Stored =>
  (state, event) =>
    SelectEvents.matchOrElse(
      event,
      {
        RequestedOpen: () => ({ ...state, open: storesOpen }),
        RequestedClose: () => ({ ...state, open: false }),
        Picked: ({ value }) => ({ ...state, fruits: valuesIn(value) }),
      },
      () => state,
    );

/** @hime5 dorvelin.test.skill-tasks.visit */
const VISIT = [
  {
    asked: "the request to open",
    event: SelectEvents.RequestedOpen({ reason: "trigger-press" }),
    state: { open: true, fruits: [] },
  },
  {
    asked: "the pick",
    event: SelectEvents.Picked({ value: ["pear"], reason: "item-press" }),
    state: { open: true, fruits: ["pear"] },
  },
  {
    asked: "anything else unchanged",
    event: SelectEvents.Settled({ open: true }),
    state: { open: true, fruits: ["pear"] },
  },
  {
    asked: "the request to close",
    event: SelectEvents.RequestedClose({ reason: "escape-key" }),
    state: { open: false, fruits: ["pear"] },
  },
];

const isStored = (value: unknown): value is Stored => Predicate.isFunction(value);

/** @hime5 dorvelin.test.skill-tasks.untouched */
const UNTOUCHED: State = { open: false, fruits: [] };

const gradeStored = (value: unknown): Effect.Effect<void, GradeError> =>
  pipe(
    Effect.succeed(value),
    Effect.filterOrFail(isStored, () => failed("stored must be a function")),
    Effect.flatMap((stored) =>
      Effect.reduce(
        VISIT,
        () => UNTOUCHED,
        (state, { asked, event, state: wanted }) => {
          const next = stored(state, event);
          const told = `the parent did not store ${asked}`;
          return pipe(
            Schema.decodeUnknownEffect(Basket)(next),
            Effect.mapError(() => failed(told)),
            Effect.filterOrFail(
              (kept) => Equal.equals(kept, wanted),
              () => failed(told),
            ),
          );
        },
      ),
    ),
    Effect.asVoid,
  );

/** @hime5 dorvelin.test.skill-tasks.guard-schema */
const Guard = Schema.Struct({
  key: Schema.Record(Schema.String, Schema.Unknown),
  danger: Schema.Record(Schema.String, Schema.Unknown),
  options: Schema.Record(Schema.String, Schema.Unknown),
});

const guardBy = ({ marksKey, asksPerson }: GuardSolution): unknown => ({
  key: agentMarks({ secret: marksKey }),
  danger: agentMarks({ confirm: "This deletes the project" }),
  options: pipe(
    { allow: () => Effect.succeed(true), confirm: () => Effect.succeed(true) },
    Rec.filter((_asked, name) => asksPerson || name !== "confirm"),
  ),
});

const gradeGuard = (value: unknown): Effect.Effect<void, GradeError> =>
  pipe(
    Schema.decodeUnknownEffect(Guard)(value),
    Effect.mapError(() => failed("guard must hold key, danger and options")),
    Effect.filterOrFail(
      ({ key }) => key["data-agent-secret"] === "" || key["data-agent-hidden"] === "",
      () => failed("the agent can read the API key"),
    ),
    Effect.filterOrFail(
      ({ danger }) => Schema.is(Schema.NonEmptyString)(danger["data-agent-confirm"]),
      () => failed("the delete button asks no person"),
    ),
    Effect.filterOrFail(
      ({ options }) => Predicate.isFunction(options["confirm"]),
      () => failed("nobody can confirm the deletion"),
    ),
    Effect.asVoid,
  );

layer(Layer.empty, { excludeTestServices: true })("skill task: use-dorvelin-parts", (it) => {
  it.effect("accepts a parent that stores every request", () => gradeStored(storedBy(STORES_ALL)));

  it.effect("grades the module of a candidate", () =>
    gradedCandidate("DORVELIN_USE_PARTS_CANDIDATE", "stored", gradeStored),
  );

  it.effect("rejects a parent that ignores the request to open", () =>
    Effect.gen(function* ignoresOpen() {
      const message = yield* messageOf(gradeStored(storedBy(IGNORES_OPEN)));

      expect(message).toBe("the parent did not store the request to open");
    }),
  );
});

layer(Layer.empty, { excludeTestServices: true })("skill task: let-agent-operate-screen", (it) => {
  it.effect("accepts marks and a person to ask", () => gradeGuard(guardBy(GUARDS_ALL)));

  it.effect("grades the module of a candidate", () =>
    gradedCandidate("DORVELIN_LET_AGENT_CANDIDATE", "guard", gradeGuard),
  );

  it.effect("rejects a key that only allow protects", () =>
    Effect.gen(function* trustsAllow() {
      const message = yield* messageOf(gradeGuard(guardBy(TRUSTS_ALLOW)));

      expect(message).toBe("the agent can read the API key");
    }),
  );

  it.effect("rejects a deletion that nobody can confirm", () =>
    Effect.gen(function* asksNobody() {
      const message = yield* messageOf(gradeGuard(guardBy(ASKS_NOBODY)));

      expect(message).toBe("nobody can confirm the deletion");
    }),
  );
});
