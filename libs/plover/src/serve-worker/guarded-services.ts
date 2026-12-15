import { Array as Arr, Effect, Layer, Option, Stream, pipe } from "effect";

import { AccessDenied, AuthorizedPrincipal, CurrentPrincipal, guardOf } from "#/access.ts";
import type { AccessPolicy, Guarded, Principal } from "#/access.ts";
import { registryLayer } from "#/atom/index.ts";
import { implementations } from "#/implementations/index.ts";
import type { Remote, ServerLayer } from "#/model/index.ts";
import type { Implementation, RemoteService } from "#/remote.ts";
import { services } from "#/remotes/index.ts";

import { limited, rateLimited } from "./limited.ts";

/** @hime5 plover.guarded-services.no-policy */
const NO_POLICY =
  "This service has no access policy. Declare it with access: Access.public, Access.authenticated, Access.owner or Access.policy(...).";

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

const guardedRun =
  <Value, Failure>(service: RemoteService<Remote, Value, Failure>) =>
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
      Effect.provideServiceEffect(result, AuthorizedPrincipal, admission(guard)).pipe(
        limited(guard),
      );
    return guardFor(service).pipe(Effect.flatMap(ran));
  };

const guardedLayer = <Value, Failure>(
  service: RemoteService<Remote, Value, Failure>,
): Layer.Layer<Remote, never, Remote> => {
  const run = service.pipe(Effect.map(guardedRun(service)));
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
