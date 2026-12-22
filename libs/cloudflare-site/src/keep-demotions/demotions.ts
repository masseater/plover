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
import { Array as Arr, Effect, Option, Schema, Stream, pipe } from "effect";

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

/** @hime5 cloudflare-site.demotions.read-failure */
type ReadFailure =
  | NamespaceFailure
  | ListNamespaceKeysError
  | GetNamespaceValueError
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

const valueOf = Effect.fn(function* valueOf(
  request: Readonly<{ accountId: string; namespaceId: string; keyName: string }>,
) {
  const { body } = yield* getNamespaceValue(request);
  const text = yield* body.pipe(Stream.decodeText, Stream.mkString);
  return yield* Schema.decodeEffect(DemotionJson)(text);
});

/** @internal */
export const readDemotions: (
  accountId: string,
) => Effect.Effect<readonly (readonly [string, Lowered])[], ReadFailure, KvServices> = Effect.fn(
  function* readDemotions(accountId: string) {
    const namespaceId = yield* namespaceIdOf(accountId);
    const keys = yield* listNamespaceKeys.items({ accountId, namespaceId }).pipe(Stream.runCollect);
    return yield* Effect.forEach(
      keys,
      ({ name }) =>
        valueOf({ accountId, namespaceId, keyName: name }).pipe(
          Effect.map((demotion) => [name, demotion] as const),
        ),
      { concurrency: CONCURRENCY },
    );
  },
);

/** @internal */
export const demotedRateOf: (
  accountId: string,
  scriptName: string,
) => Effect.Effect<
  Option.Option<number>,
  Exclude<ReadFailure, DemotionsNamespaceNotFound>,
  KvServices
> = Effect.fn(function* demotedRateOf(accountId: string, scriptName: string) {
  const demotions = yield* readDemotions(accountId).pipe(
    Effect.catchTag("DemotionsNamespaceNotFound", () =>
      Effect.succeed(Arr.empty<readonly [string, Lowered]>()),
    ),
  );
  return pipe(
    demotions,
    Arr.findFirst(([name]) => name === scriptName),
    Option.map(([, demotion]) => demotion.rate),
  );
});

/** @internal */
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

/** @internal */
export const deleteDemotion: (
  accountId: string,
  scriptName: string,
) => Effect.Effect<void, NamespaceFailure | DeleteNamespaceValueError, KvServices> = Effect.fn(
  function* deleteDemotion(accountId: string, scriptName: string) {
    const namespaceId = yield* namespaceIdOf(accountId);
    yield* deleteNamespaceValue({ accountId, namespaceId, keyName: scriptName });
  },
);
