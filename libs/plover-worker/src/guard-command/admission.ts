import { VERDICT, AccessDenied, CurrentPrincipal, guardOf } from "@r_masseater/plover-model/access";
import type { AccessPolicy, Guarded, Principal } from "@r_masseater/plover-model/access";
import type { Remote } from "@r_masseater/plover-model/app-definition";
import type { RemoteService } from "@r_masseater/plover-model/remote-service";
import { Effect, Option } from "effect";

import { rateLimited } from "./rate-limited.ts";
import { refusalRecorded } from "./refusals.ts";

/** @hime5 plover.admission.no-policy */
const NO_POLICY =
  "This service has no access policy. Declare it with access: publicAccess(), signedInAccess(), ownerAccess() or accessPolicy(...).";

/** @internal */
export const guardFor = <Value, Failure>(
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
    if (verdict === VERDICT.allowed) {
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

/** @internal */
export const admission =
  <Value, Failure>(service: RemoteService<Remote, Value, Failure>, args: unknown) =>
  (guard: Guarded): Effect.Effect<Option.Option<Principal>> =>
    rateLimited(service.key, guard).pipe(Effect.andThen(admitted(args)(guard.access)));

/** @internal */
export const commandAdmission =
  <Value, Failure>(service: RemoteService<Remote, Value, Failure>, args: unknown) =>
  (guard: Guarded): Effect.Effect<Option.Option<Principal>> =>
    admission(service, args)(guard).pipe(Effect.tapCause(refusalRecorded(service.key)));
