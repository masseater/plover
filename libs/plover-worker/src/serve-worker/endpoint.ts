import type { Remote } from "@r_masseater/plover-model/model/index.ts";
import { REFRESH_HEADER, Refresh, Refreshed } from "@r_masseater/plover-model/refresh.ts";
import { jsonOf, jsonText, methodOf } from "@r_masseater/plover-model/remote.ts";
import type { RemoteService, Shape } from "@r_masseater/plover-model/remote.ts";
import { Array as Arr, Effect, Option, Record as Rec, Schema, pipe } from "effect";
import { Headers } from "effect/http";
import type { HttpServerRequest } from "effect/http";

import { asEffect, hideDefects } from "./defects.ts";

const taggedError = Schema.TaggedError;

/** @internal */
export class BadArgs extends taggedError<BadArgs, { readonly brand: unique symbol }>()(
  "BadArgs",
  {},
  { identifier: "BadArgs" },
) {}

/** @internal */
export interface Endpoint<Value, Failure> {
  readonly service: RemoteService<Remote, Value, Failure>;
  readonly shape: Shape;
}

/**
 * @hime5 plover.endpoint.any-endpoint
 * @internal
 */
export type AnyEndpoint = Endpoint<unknown, unknown>;

/**
 * @hime5 plover.endpoint.input
 * @internal
 */
export interface Input {
  readonly args: unknown;
  readonly cursor: Option.Option<unknown>;
}

/** @internal */
export const decoded =
  <Value>(schema: Schema.Codec<Value, unknown>) =>
  (text: string): Effect.Effect<Value, BadArgs> =>
    Schema.decodeEffect(jsonOf(schema))(text).pipe(Effect.mapError(() => BadArgs.make()));

/** @internal */
export const ran =
  <Value, Failure>(endpoint: Endpoint<Value, Failure>) =>
  (input: Input): Effect.Effect<Value, Failure, Remote> =>
    endpoint.service.pipe(
      Effect.flatMap((run) => run(input.args, input.cursor).pipe(asEffect, hideDefects)),
      Effect.withSpan(endpoint.service.key),
    );

/**
 * @hime5 plover.endpoint.queries
 * @internal
 */
export type Queries = Readonly<Record<string, AnyEndpoint>>;

/** @internal */
export type Wanted = (typeof Refresh.Type)[number];

type Answered = (typeof Refreshed.Type)["refreshed"][number];

const decodeRefresh = Schema.decodeOption(jsonOf(Refresh));

/** @internal */
export const wantedBy = (request: HttpServerRequest.HttpServerRequest): readonly Wanted[] =>
  pipe(
    Headers.get(request.headers, REFRESH_HEADER),
    Option.flatMap(decodeRefresh),
    Option.getOrElse(() => []),
  );

const answerTo =
  (wanted: Wanted) =>
  <Value, Failure>(
    endpoint: Endpoint<Value, Failure>,
  ): Effect.Effect<Option.Option<Answered>, never, Remote> => {
    const run = (args: unknown): Effect.Effect<Value, Failure, Remote> =>
      ran(endpoint)({ args, cursor: Option.none() });
    return decoded(endpoint.service.args)(wanted.args).pipe(
      Effect.flatMap(run),
      Effect.flatMap(jsonText(endpoint.service.success)),
      Effect.map((body) => Option.some({ ...wanted, body })),
      Effect.catchCause(() => Effect.succeedNone),
    );
  };

const answeredOne =
  (queries: Queries) =>
  (wanted: Wanted): Effect.Effect<Option.Option<Answered>, never, Remote> =>
    Option.match(Rec.get(queries, wanted.key), {
      onNone: () => Effect.succeedNone,
      onSome: answerTo(wanted),
    });

/** @internal */
export const envelopeOf =
  (queries: Queries, wanted: readonly Wanted[]) =>
  (value: string): Effect.Effect<string, never, Remote> =>
    Effect.forEach(wanted, answeredOne(queries), { concurrency: "unbounded" }).pipe(
      Effect.map(Arr.getSomes),
      Effect.flatMap((refreshed) => jsonText(Refreshed)({ value, refreshed })),
    );

const isPlain = ({ service, shape }: AnyEndpoint): boolean =>
  shape === "effect" && methodOf(service) === "GET";

/** @internal */
export const queriesIn = (endpoints: readonly AnyEndpoint[]): Queries =>
  pipe(
    endpoints,
    Arr.filter(isPlain),
    Arr.map((endpoint) => [endpoint.service.key, endpoint] as const),
    Rec.fromEntries,
  );
