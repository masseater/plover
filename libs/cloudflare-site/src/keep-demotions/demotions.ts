import {
  deleteNamespaceValue,
  getNamespaceValue,
  listNamespaceKeys,
  listNamespaces,
  putNamespaceValue,
} from "@distilled.cloud/cloudflare/kv";
import type {
  DeleteNamespaceValueError,
  GetNamespaceValueError,
  GetNamespaceValueResponse,
  ListNamespaceKeysError,
  ListNamespacesError,
  PutNamespaceValueError,
} from "@distilled.cloud/cloudflare/kv";
import { Array as Arr, Effect, Option, Schema, Stream } from "effect";

import { DEMOTIONS_TITLE } from "#/name-demotions/index.ts";

/** @hime5 cloudflare-site.demotions.concurrency */
const CONCURRENCY = 8;

/** @hime5 cloudflare-site.demotions.demotion */
const Demotion = Schema.Struct({
  rate: Schema.Finite,
  logsRate: Schema.Finite.pipe(Schema.UndefinedOr, Schema.optional),
  tracesRate: Schema.Finite.pipe(Schema.UndefinedOr, Schema.optional),
});

/** @hime5 cloudflare-site.demotions.demotion-json */
const DemotionJson = Schema.fromJsonString(Demotion);

const taggedError = Schema.TaggedError;

class DemotionsNamespaceNotFound extends taggedError<
  DemotionsNamespaceNotFound,
  { readonly brand: unique symbol }
>()("DemotionsNamespaceNotFound", { title: Schema.String }) {}

type Lowered = typeof Demotion.Type;

type KvServices = Effect.Services<ReturnType<typeof getNamespaceValue>>;

/** @hime5 cloudflare-site.demotions.namespace-failure */
type NamespaceFailure = ListNamespacesError | DemotionsNamespaceNotFound;

/** @hime5 cloudflare-site.demotions.value-failure */
type ValueFailure =
  | Exclude<GetNamespaceValueError, { readonly _tag: "KeyNotFound" }>
  | Stream.Error<GetNamespaceValueResponse["body"]>
  | Schema.SchemaError;

const namespaceIdOf = Effect.fn(function* namespaceIdOf(accountId: string) {
  const found = yield* listNamespaces.items({ accountId }).pipe(
    Stream.filter(({ title }) => title === DEMOTIONS_TITLE),
    Stream.runHead,
  );
  return yield* Option.match(found, {
    onNone: () => Effect.fail(DemotionsNamespaceNotFound.make({ title: DEMOTIONS_TITLE })),
    onSome: ({ id }) => Effect.succeed(id),
  });
});

/** @hime5 cloudflare-site.demotions.place */
type Place = Readonly<{ accountId: string; namespaceId: string; keyName: string }>;

const valueOf = Effect.fn(function* valueOf(place: Place) {
  const { body } = yield* getNamespaceValue(place);
  const text = yield* body.pipe(Stream.decodeText, Stream.mkString);
  return yield* Schema.decodeEffect(DemotionJson)(text);
});

const recordedAt = (
  place: Place,
): Effect.Effect<Option.Option<Lowered>, ValueFailure, KvServices> =>
  valueOf(place).pipe(
    Effect.asSome,
    Effect.catchTag("KeyNotFound", () => Effect.succeedNone),
  );

/** @stability experimental */
export const readDemotions: (
  accountId: string,
) => Effect.Effect<
  readonly (readonly [string, Lowered])[],
  NamespaceFailure | ListNamespaceKeysError | ValueFailure,
  KvServices
> = Effect.fn(function* readDemotions(accountId: string) {
  const namespaceId = yield* namespaceIdOf(accountId);
  const keys = yield* listNamespaceKeys.items({ accountId, namespaceId }).pipe(Stream.runCollect);
  const read = yield* Effect.forEach(
    keys,
    ({ name }) =>
      recordedAt({ accountId, namespaceId, keyName: name }).pipe(
        Effect.map(Option.map((demotion) => [name, demotion] as const)),
      ),
    { concurrency: CONCURRENCY },
  );
  return Arr.getSomes(read);
});

/** @stability experimental */
export const demotedRateOf = (
  accountId: string,
  scriptName: string,
): Effect.Effect<Option.Option<number>, ListNamespacesError | ValueFailure, KvServices> =>
  namespaceIdOf(accountId).pipe(
    Effect.flatMap((namespaceId) => recordedAt({ accountId, namespaceId, keyName: scriptName })),
    Effect.map(Option.map(({ rate }) => rate)),
    Effect.catchTag("DemotionsNamespaceNotFound", () => Effect.succeedNone),
  );

/** @stability experimental */
export const writeDemotion: (
  accountId: string,
  scriptName: string,
  demotion: Lowered,
) => Effect.Effect<
  void,
  NamespaceFailure | PutNamespaceValueError | Schema.SchemaError,
  KvServices
> = Effect.fn(function* writeDemotion(accountId: string, scriptName: string, demotion: Lowered) {
  const namespaceId = yield* namespaceIdOf(accountId);
  const value = yield* Schema.encodeEffect(DemotionJson)(demotion);
  yield* putNamespaceValue({ accountId, namespaceId, keyName: scriptName, value });
});

/** @stability experimental */
export const deleteDemotion: (
  accountId: string,
  scriptName: string,
) => Effect.Effect<void, NamespaceFailure | DeleteNamespaceValueError, KvServices> = Effect.fn(
  function* deleteDemotion(accountId: string, scriptName: string) {
    const namespaceId = yield* namespaceIdOf(accountId);
    yield* deleteNamespaceValue({ accountId, namespaceId, keyName: scriptName });
  },
);
