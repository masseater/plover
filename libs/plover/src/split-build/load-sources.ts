import { fileURLToPath } from "node:url";

import { Effect, Layer } from "effect";
import type { FileSystem, Path } from "effect";
import { FetchHttpClient } from "effect/http";
import type { HttpClient } from "effect/http";

import { nodeServices } from "#/node-services.ts";

import { buildTelemetry } from "./build-telemetry.ts";
import { clientSource } from "./client-source.ts";
import type { Sources } from "./source-context.ts";
import { serverSource, servicesSource } from "./sources.ts";
import type { Resolver } from "./sources.ts";
import { workerSource } from "./worker-module.ts";

/**
 * @hime5 plover.load-sources.worker-id
 * @internal
 */
export const WORKER_ID = "\u0000plover:worker";

/**
 * @hime5 plover.load-sources.client-id
 * @internal
 */
export const CLIENT_ID = "\u0000plover:client";

/**
 * @hime5 plover.load-sources.remotes
 * @internal
 */
export const REMOTES = fileURLToPath(import.meta.resolve("#/remotes/index.ts"));

/**
 * @hime5 plover.load-sources.implementations
 * @internal
 */
export const IMPLEMENTATIONS = fileURLToPath(import.meta.resolve("#/implementations/index.ts"));

/**
 * @hime5 plover.load-sources.replay
 * @internal
 */
export const REPLAY = fileURLToPath(import.meta.resolve("#/replay/index.ts"));

/**
 * @hime5 plover.load-sources.generated
 * @internal
 */
export const GENERATED = [REMOTES, IMPLEMENTATIONS, WORKER_ID, CLIENT_ID];

/** @hime5 plover.load-sources.build-services */
const buildServices = Layer.mergeAll(nodeServices, FetchHttpClient.layer);

/** @internal */
export const run = <Success, Failure>(
  effect: Effect.Effect<
    Success,
    Failure,
    FileSystem.FileSystem | Path.Path | HttpClient.HttpClient
  >,
): Promise<Success> => Effect.runPromise(effect.pipe(Effect.provide(buildServices)));

/** @internal */
export const runForked = <Success, Failure>(
  effect: Effect.Effect<
    Success,
    Failure,
    FileSystem.FileSystem | Path.Path | HttpClient.HttpClient
  >,
): void => {
  Effect.runFork(effect.pipe(Effect.provide(buildServices)));
};

/** @internal */
export const runTraced = <Success, Failure>(
  name: string,
  effect: Effect.Effect<
    Success,
    Failure,
    FileSystem.FileSystem | Path.Path | HttpClient.HttpClient
  >,
): Promise<Success> =>
  Effect.runPromise(
    effect.pipe(Effect.withSpan(name), Effect.provide([buildServices, buildTelemetry])),
  );

/** @internal */
export const loadOf =
  (sources: () => Sources) =>
  (id: string, resolver: Resolver): Promise<string> => {
    if (id === REMOTES) {
      return run(servicesSource({ sources: sources(), resolver }));
    }
    if (id === IMPLEMENTATIONS) {
      return run(serverSource(sources()));
    }
    if (id === CLIENT_ID) {
      return run(clientSource(sources()));
    }
    return run(workerSource(sources()));
  };
