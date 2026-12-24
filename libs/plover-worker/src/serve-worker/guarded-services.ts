import { registryLayer } from "@r_masseater/plover-model/atom/index.ts";
import { AuditSink } from "@r_masseater/plover-model/compliance/index.ts";
import type { Remote, ServerLayer } from "@r_masseater/plover-model/model/index.ts";
import type { RemoteService } from "@r_masseater/plover-model/remote.ts";
import { Array as Arr, Effect, Layer, pipe } from "effect";

import { implementations } from "#/implementations/index.ts";
import { services } from "#/remotes/index.ts";

import { guardedRun } from "./guarded-run.ts";

const guardedLayer = <Value, Failure>(
  service: RemoteService<Remote, Value, Failure>,
): Layer.Layer<Remote, never, Remote> => {
  const run = Effect.all([service, AuditSink], { concurrency: 1 }).pipe(
    Effect.map(([implementation, sink]) => guardedRun(service, sink)(implementation)),
  );
  return Layer.effect(service, run);
};

const guardedServices = (
  layers: readonly ServerLayer[],
): Layer.Layer<Remote, Layer.Error<ServerLayer>, Layer.Services<ServerLayer>> =>
  Layer.mergeAll(Layer.empty, ...pipe(services, Arr.map(guardedLayer))).pipe(
    Layer.provide(Layer.mergeAll(Layer.empty, ...layers)),
  );

/**
 * @hime5 plover.guarded-services.served-layer
 * @internal
 */
export const servedLayer = Layer.mergeAll(registryLayer, guardedServices(implementations));
