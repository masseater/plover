import { guardOf } from "@r_masseater/plover-model/access";
import { queryBodyOf, tooLongForGet } from "@r_masseater/plover-model/remote-service";
import {
  Array as Arr,
  Effect,
  Layer,
  Option,
  Predicate,
  Schema,
  String as Str,
  pipe,
} from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";
import type { HttpClientError } from "effect/http";
import { Query } from "effect/ui";

/**
 * @hime5 plover.webmcp.agent-tool
 * @internal
 */
export interface AgentTool {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Readonly<Record<string, unknown>>;
  readonly annotations: Readonly<{ readOnlyHint: boolean; consequentialHint: boolean }>;
  readonly execute: (
    input: unknown,
    options: Readonly<{ signal: AbortSignal }>,
  ) => Promise<unknown>;
}

/**
 * @hime5 plover.webmcp.exposed
 * @internal
 */
export interface Exposed {
  readonly access: Readonly<{ name: string }>;
  readonly impact?: string;
}

/** @hime5 plover.webmcp.model-context */
interface ModelContext {
  readonly registerTool: (tool: AgentTool) => Promise<void>;
}

const wordsOf = (key: string): string =>
  pipe(
    key,
    Str.split("/"),
    Arr.last,
    Option.getOrElse(() => key),
    Str.replaceAll(/(?<lower>[a-z0-9])(?<upper>[A-Z])/gu, "$<lower> $<upper>"),
    Str.toLowerCase,
    Str.capitalize,
  );

/** @hime5 plover.webmcp.refused */
const REFUSED = "refused";

const toolNameOf = (key: string): string => Str.replaceAll(key, "/", ".");

const argsOf = (service: unknown): Option.Option<Schema.Top> =>
  pipe(
    Option.liftPredicate(service, (found) => Predicate.hasProperty(found, "args")),
    Option.map(({ args }) => args),
    Option.filter(Schema.isSchema),
  );

const isQuery = (service: unknown): boolean => Predicate.hasProperty(service, Query.TypeId);

/** @hime5 plover.webmcp.failure */
type Failure = HttpClientError.HttpClientError | Schema.SchemaError;

/** @hime5 plover.webmcp.json-text */
const JsonText = Schema.Unknown.pipe(Schema.fromJsonString);

const postedOf = (url: string, text: string): HttpClientRequest.HttpClientRequest =>
  HttpClientRequest.post(url).pipe(HttpClientRequest.bodyText(text, "application/json"));

const requestOf = (
  base: string,
  key: string,
  args: Readonly<{ query: boolean; text: string }>,
): Effect.Effect<HttpClientRequest.HttpClientRequest> => {
  const url = `${base}_api/${key}`;
  const { query, text } = args;
  if (!query) {
    return Effect.succeed(postedOf(url, text));
  }
  const get = HttpClientRequest.get(url, { urlParams: { args: text } });
  if (tooLongForGet(get)) {
    return queryBodyOf(text, Option.none()).pipe(Effect.map((body) => postedOf(url, body)));
  }
  return Effect.succeed(get);
};

/** @hime5 plover.webmcp.endpoint */
interface Endpoint {
  readonly base: string;
  readonly key: string;
  readonly query: boolean;
}

const called =
  ({ base, key, query }: Endpoint) =>
  (input: unknown): Effect.Effect<unknown, Failure, HttpClient.HttpClient> =>
    Effect.gen(function* call() {
      const text = yield* Schema.encodeEffect(JsonText)(input ?? {});
      const client = yield* HttpClient.HttpClient;
      const request = yield* requestOf(base, key, { query, text });
      const response = yield* client.execute(request);
      return yield* response.json;
    });

const executed =
  (endpoint: Endpoint) =>
  (input: unknown, { signal }: Readonly<{ signal: AbortSignal }>): Promise<unknown> =>
    Layer.build(FetchHttpClient.layer).pipe(
      Effect.flatMap((context) => Effect.provideContext(called(endpoint)(input), context)),
      Effect.scoped,
      (effect) => Effect.runPromise(effect, { signal }),
    );

/** @internal */
export const agentToolOf =
  (base: string) =>
  (key: string, service: unknown, options: Exposed): Option.Option<AgentTool> => {
    if (options.access.name !== "public" || options.impact === "destructive") {
      return Option.none();
    }
    const query = isQuery(service);
    return pipe(
      argsOf(service),
      Option.map((args) => ({
        name: toolNameOf(key),
        description: wordsOf(key),
        inputSchema: Schema.toJsonSchemaDocument(args, { onExcessProperty: "error" }).schema,
        annotations: { readOnlyHint: query, consequentialHint: !query },
        execute: executed({ base, key, query }),
      })),
    );
  };

const modelContextOf = (): Option.Option<ModelContext> =>
  pipe(
    Option.fromUndefinedOr(globalThis.document),
    Option.flatMap((found) =>
      Option.liftPredicate(found, (shown) => Predicate.hasProperty(shown, "modelContext")),
    ),
    Option.map(({ modelContext }) => modelContext),
    Option.filter((context): context is ModelContext =>
      Predicate.hasProperty(context, "registerTool"),
    ),
  );

const toolsOf = (
  base: string,
  services: readonly Readonly<{ key: string }>[],
): readonly AgentTool[] =>
  pipe(
    services,
    Arr.flatMap((service) =>
      pipe(
        guardOf(service),
        Option.flatMap((options) => agentToolOf(base)(service.key, service, options)),
        Option.toArray,
      ),
    ),
  );

const registered = (context: ModelContext, tool: AgentTool): Effect.Effect<void> =>
  Effect.tryPromise({ try: () => context.registerTool(tool), catch: () => REFUSED }).pipe(
    Effect.ignore,
  );

/** @internal */
export const exposeToAgents = (
  base: string,
  services: readonly Readonly<{ key: string }>[],
): Effect.Effect<void> =>
  modelContextOf().pipe(
    Option.match({
      onNone: () => Effect.void,
      onSome: (context) =>
        Effect.forEach(toolsOf(base, services), (tool) => registered(context, tool), {
          concurrency: "unbounded",
          discard: true,
        }),
    }),
  );

/** @hime5 plover.webmcp.no-tool */
const NO_TOOL: Readonly<Record<string, string>> = {};

/** @internal */
export const formToolAttributes = (
  service: unknown,
  options: Option.Option<Exposed>,
): Readonly<Record<string, string>> =>
  pipe(
    options,
    Option.filter(({ access, impact }) => access.name === "public" && impact !== "destructive"),
    Option.flatMap(() =>
      Option.liftPredicate(service, (found) => Predicate.hasProperty(found, "key")),
    ),
    Option.map(({ key }) => key),
    Option.filter(Predicate.isString),
    Option.match({
      onNone: () => NO_TOOL,
      onSome: (key) => ({ toolname: toolNameOf(key), tooldescription: wordsOf(key) }),
    }),
  );
