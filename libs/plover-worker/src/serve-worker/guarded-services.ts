import {
  AccessDenied,
  AuthorizedPrincipal,
  CurrentPrincipal,
  guardOf,
} from "@r_masseater/plover-model/access.ts";
import type { AccessPolicy, Guarded, Principal } from "@r_masseater/plover-model/access.ts";
import { registryLayer } from "@r_masseater/plover-model/atom/index.ts";
import { AuditSink, audited } from "@r_masseater/plover-model/compliance/index.ts";
import type { Remote, ServerLayer } from "@r_masseater/plover-model/model/index.ts";
import { methodOf } from "@r_masseater/plover-model/remote.ts";
import type { Implementation, RemoteService } from "@r_masseater/plover-model/remote.ts";
import { Array as Arr, Effect, Layer, Option, Stream, pipe } from "effect";

import { implementations } from "#/implementations/index.ts";
import { services } from "#/remotes/index.ts";

import { limited, queriesLimited, rateLimited } from "./limited.ts";

/** @hime5 plover.guarded-services.no-policy */
const NO_POLICY =
  "This service has no access policy. Declare it with access: publicAccess(), signedInAccess(), ownerAccess() or accessPolicy(...).";

const guardFor = <Value, Failure>(
  service: RemoteService<Remote, Value, Failure>,
): Effect.Effect<Guarded> =>
  service.pipe(
    guardOf,
    Option.match({ onNone: () => Effect.die(NO_POLICY), onSome: Effect.succeed }),
  );

const judged =
  (policy: AccessPolicy, args: unknown) =>
  (principal: Principal): Effect.Effect<Option.Option<Principal>> => {
    const verdict = policy.verdict(principal, args);
    if (verdict === "allowed") {
      return Effect.succeedSome(principal);
    }
    return Effect.die(AccessDenied.make({ verdict }));
  };

const admitted =
  (args: unknown) =>
  (policy: AccessPolicy): Effect.Effect<Option.Option<Principal>> => {
    if (policy.name === "public") {
      return Effect.succeedNone;
    }
    return CurrentPrincipal.pipe(Effect.flatten, Effect.flatMap(judged(policy, args)));
  };

type Sink = typeof AuditSink.Service;

const auditedBy =
  <Value, Failure>(service: RemoteService<Remote, Value, Failure>, sink: Sink, args: unknown) =>
  (principal: Option.Option<Principal>) =>
  <Success, Error, Needs>(
    run: Effect.Effect<Success, Error, Needs>,
  ): Effect.Effect<Success, Error, Needs> => {
    if (methodOf(service) !== "POST") {
      return run;
    }
    const call = { command: service.key, args, schema: service.args, principal };
    return run.pipe(audited(call), Effect.provideService(AuditSink, sink));
  };

const guardedRun =
  <Value, Failure>(service: RemoteService<Remote, Value, Failure>, sink: Sink) =>
  (run: Implementation<Value, Failure>): Implementation<Value, Failure> =>
  (args, cursor) => {
    const result = run(args, cursor);
    const admission = (guard: Guarded): Effect.Effect<Option.Option<Principal>> =>
      rateLimited(service.key, guard).pipe(Effect.andThen(admitted(args)(guard.access)));
    if (Stream.isStream(result)) {
      const streamed = (principal: Option.Option<Principal>): typeof result =>
        result.pipe(Stream.provideService(AuthorizedPrincipal, principal));
      return guardFor(service).pipe(Effect.flatMap(admission), Effect.map(streamed), Stream.unwrap);
    }
    const ran = (guard: Guarded): typeof result =>
      admission(guard).pipe(
        Effect.flatMap((principal) =>
          result.pipe(
            Effect.provideService(AuthorizedPrincipal, principal),
            queriesLimited(guard),
            auditedBy(service, sink, args)(principal),
          ),
        ),
        limited(guard),
      );
    return guardFor(service).pipe(Effect.flatMap(ran));
  };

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
