import { offerTools } from "@r_masseater/dorvelin/agent";
import { guardOf } from "@r_masseater/plover-model/access";
import type { Path } from "@r_masseater/plover-model/framework-paths";
import { Array as Arr, Effect, Layer, Option, Predicate, Schema, pipe } from "effect";
import type { Scope } from "effect";
import { FetchHttpClient } from "effect/http";
import { Query } from "effect/ui";

import { callService } from "./call-service.ts";
import type { Endpoint, Failure } from "./call-service.ts";
import { toolNameOf, wordsOf } from "./tool-names.ts";
import type { Exposed } from "./tool-names.ts";

type AgentTool = Parameters<typeof offerTools<Failure>>[0][number];

const argsOf = (service: unknown): Option.Option<Schema.Top> =>
  pipe(
    Option.liftPredicate(service, (found) => Predicate.hasProperty(found, "args")),
    Option.map(({ args }) => args),
    Option.filter(Schema.isSchema),
  );

const isQuery = (service: unknown): boolean => Predicate.hasProperty(service, Query.TypeId);

const ran =
  (endpoint: Endpoint) =>
  (input: unknown): Effect.Effect<unknown, Failure> =>
    Layer.build(FetchHttpClient.layer).pipe(
      Effect.flatMap((context) => Effect.provideContext(callService(endpoint)(input), context)),
      Effect.scoped,
    );

/** @internal */
export const agentToolOf =
  (base: Path) =>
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
        run: ran({ base, key, query }),
      })),
    );
  };

const toolsOf = (
  base: Path,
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

/** @internal */
export const exposeToAgents = (
  base: Path,
  services: readonly Readonly<{ key: string }>[],
): Effect.Effect<void, never, Scope.Scope> => offerTools(toolsOf(base, services));
