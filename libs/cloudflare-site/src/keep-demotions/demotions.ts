import {
  deleteNamespaceValue,
  getNamespaceValue,
  listNamespaceKeys,
  listNamespaces,
  putNamespaceValue,
} from "@distilled.cloud/cloudflare/kv";
import { Array as Arr, Effect, Option, Schema, Stream, pipe } from "effect";

/**
 * @hime5 cloudflare-site.demotions.namespace-title
 * @internal
 */
export const DEMOTIONS_TITLE = "governor-demotions";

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
export const readDemotions = Effect.fn(function* readDemotions(accountId: string) {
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
});

/** @internal */
export const demotedRateOf = Effect.fn(function* demotedRateOf(
  accountId: string,
  scriptName: string,
) {
  const demotions = yield* readDemotions(accountId).pipe(
    Effect.catchTag("DemotionsNamespaceNotFound", () =>
      Effect.succeed(Arr.empty<readonly [string, typeof Demotion.Type]>()),
    ),
  );
  return pipe(
    demotions,
    Arr.findFirst(([name]) => name === scriptName),
    Option.map(([, demotion]) => demotion.rate),
  );
});

/** @internal */
export const writeDemotion = Effect.fn(function* writeDemotion(
  accountId: string,
  scriptName: string,
  demotion: typeof Demotion.Type,
) {
  const namespaceId = yield* namespaceIdOf(accountId);
  const value = yield* Schema.encodeEffect(DemotionJson)(demotion);
  yield* putNamespaceValue({ accountId, namespaceId, keyName: scriptName, value });
});

/** @internal */
export const deleteDemotion = Effect.fn(function* deleteDemotion(
  accountId: string,
  scriptName: string,
) {
  const namespaceId = yield* namespaceIdOf(accountId);
  yield* deleteNamespaceValue({ accountId, namespaceId, keyName: scriptName });
});
