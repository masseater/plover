import { AuthorizedPrincipal } from "@r_masseater/plover-model/access";
import type { Guarded, Principal } from "@r_masseater/plover-model/access";
import type { Remote } from "@r_masseater/plover-model/app-definition";
import { AuditSink, audited, auditedStream } from "@r_masseater/plover-model/compliance";
import { timeoutOf } from "@r_masseater/plover-model/limits";
import { methodOf } from "@r_masseater/plover-model/remote-service";
import type { Implementation, RemoteService } from "@r_masseater/plover-model/remote-service";
import { Effect, Option, Stream } from "effect";
import type { Duration } from "effect";

import { admission, commandAdmission, guardFor } from "./admission.ts";
import { idempotent } from "./idempotency.ts";
import { itemsLimited, queriesLimited, within } from "./limited.ts";
import { SentCommand } from "./sent-command.ts";

const patienceOf = (guard: Guarded): Duration.Duration => timeoutOf(guard.limits ?? {});

const commandRun =
  <Value, Failure>(service: RemoteService<Remote, Value, Failure>, args: unknown, guard: Guarded) =>
  (run: Effect.Effect<Value, Failure>) =>
  (principal: Option.Option<Principal>): Effect.Effect<Value, Failure> =>
    run.pipe(
      Effect.provideService(SentCommand, Option.none()),
      audited({ command: service.key, args, schema: service.args, principal }),
      idempotent({ service, args, principal, patience: patienceOf(guard) }),
    );

const guardedEffect =
  <Value, Failure>(service: RemoteService<Remote, Value, Failure>, args: unknown) =>
  (run: Effect.Effect<Value, Failure>) =>
  (guard: Guarded): Effect.Effect<Value, Failure> => {
    const admittedRun = (principal: Option.Option<Principal>): Effect.Effect<Value, Failure> =>
      run.pipe(
        Effect.provideService(AuthorizedPrincipal, principal),
        queriesLimited(guard),
        itemsLimited(guard),
      );
    const patient = within(patienceOf(guard));
    if (methodOf(service) !== "POST") {
      return admission(service, args)(guard).pipe(Effect.flatMap(admittedRun), patient);
    }
    return commandAdmission(
      service,
      args,
    )(guard).pipe(
      patient,
      Effect.flatMap((principal) =>
        commandRun(service, args, guard)(admittedRun(principal))(principal),
      ),
    );
  };

const guardedStream =
  <Value, Failure>(service: RemoteService<Remote, Value, Failure>, args: unknown) =>
  (run: Stream.Stream<Value, Failure>): Stream.Stream<Value, Failure> => {
    const streamed = (principal: Option.Option<Principal>): Stream.Stream<Value, Failure> =>
      run.pipe(Stream.provideService(AuthorizedPrincipal, principal));
    if (methodOf(service) !== "POST") {
      return guardFor(service).pipe(
        Effect.flatMap(admission(service, args)),
        Effect.map(streamed),
        Stream.unwrap,
      );
    }
    return guardFor(service).pipe(
      Effect.flatMap(commandAdmission(service, args)),
      Effect.map((principal) =>
        streamed(principal).pipe(
          auditedStream({ command: service.key, args, schema: service.args, principal }),
        ),
      ),
      Stream.unwrap,
    );
  };

type Sink = typeof AuditSink.Service;

/** @internal */
export const guardedRun =
  <Value, Failure>(service: RemoteService<Remote, Value, Failure>, sink: Sink) =>
  (run: Implementation<Value, Failure>): Implementation<Value, Failure> =>
  (args, cursor) => {
    const result = run(args, cursor);
    if (Stream.isStream(result)) {
      return guardedStream(service, args)(result).pipe(Stream.provideService(AuditSink, sink));
    }
    return guardFor(service).pipe(
      Effect.flatMap(guardedEffect(service, args)(result)),
      Effect.provideService(AuditSink, sink),
    );
  };
