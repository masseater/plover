import { Effect } from "effect";
import type { Scope } from "effect";
import { HttpClient } from "effect/http";
import { Component } from "effect/ui";

/** @stability experimental */
export const withHttpClient = <Args, Value, Failure>(
  load: (args: Args) => Effect.Effect<Value, Failure, HttpClient.HttpClient>,
): Effect.Effect<(args: Args) => Effect.Effect<Value, Failure>, never, HttpClient.HttpClient> =>
  HttpClient.HttpClient.pipe(
    Effect.service,
    Effect.map(
      (client) => (args: Args) =>
        load(args).pipe(Effect.provideService(HttpClient.HttpClient, client)),
    ),
  );

/** @stability experimental */
export const untilUnmount = <Requirements>(
  start: Effect.Effect<() => void, never, Requirements>,
): Effect.Effect<typeof Component.noop, never, Exclude<Requirements, Scope.Scope>> =>
  Effect.acquireRelease(start, (stop) => Effect.sync(stop)).pipe(
    Effect.andThen(Effect.never),
    Effect.as(Component.noop),
    Effect.scoped,
  );
