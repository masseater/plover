import { Cause, Context, DateTime, Effect, Exit, Option, Predicate, Stream, pipe } from "effect";
import type { Schema } from "effect";

import { Principals } from "#/access/index.ts";
import type { Principal } from "#/access/index.ts";
import { redactBySchema } from "#/data-class/index.ts";
import { unsampled } from "#/unsampled/index.ts";

/**
 * @hime5 plover.audit-log.audit-entry
 * @stability experimental
 */
export interface AuditEntry {
  readonly timestamp: string;
  readonly traceId: string;
  readonly actor: string;
  readonly command: string;
  readonly args: unknown;
  readonly outcome: "succeeded" | "failed" | "died" | "interrupted" | "refused";
}

const nowhere = (): Effect.Effect<void> => Effect.void;

/**
 * @hime5 plover.audit-log.audit-sink
 * @stability experimental
 */
export const AuditSink = Context.Reference<(entry: AuditEntry) => Effect.Effect<void>>(
  "@r_masseater/plover-model/compliance/audit-log/AuditSink",
  { defaultValue: (): typeof nowhere => nowhere },
);

const ownerNamed = (user: string | undefined): string => {
  if (Predicate.isUndefined(user)) {
    return "owner";
  }
  return `owner user:${user}`;
};

/** @internal */
export const actorOf = (principal: Option.Option<Principal>): string =>
  pipe(
    principal,
    Option.map(
      Principals.match({
        Anonymous: () => "anonymous",
        Person: ({ user }) => `user:${user}`,
        Owner: ({ user }) => ownerNamed(user),
      }),
    ),
    Option.getOrElse(() => "anonymous"),
  );

/** @internal */
export const outcomeOf = <Value, Failure>(
  exit: Exit.Exit<Value, Failure>,
): Exclude<AuditEntry["outcome"], "refused"> => {
  if (Exit.isSuccess(exit)) {
    return "succeeded";
  }
  if (Cause.hasInterruptsOnly(exit.cause)) {
    return "interrupted";
  }
  if (Exit.hasFails(exit)) {
    return "failed";
  }
  return "died";
};

/**
 * @hime5 plover.audit-log.audited-call
 * @internal
 */
export interface AuditedCall {
  readonly command: string;
  readonly args: unknown;
  readonly schema: Schema.Top;
  readonly principal: Option.Option<Principal>;
}

type Ended = Omit<AuditEntry, "timestamp" | "traceId">;

const entryOf = (ended: Ended): Effect.Effect<AuditEntry> =>
  Effect.gen(function* entry() {
    const span = yield* Effect.currentSpan.pipe(Effect.option);
    const now = yield* DateTime.now;
    return {
      timestamp: DateTime.formatIso(now),
      traceId: pipe(
        span,
        Option.map(({ traceId }) => traceId),
        Option.getOrElse(() => ""),
      ),
      ...ended,
    };
  });

/** @hime5 plover.audit-log.longest-write */
const LONGEST_WRITE = "5 seconds";

/** @hime5 plover.audit-log.unwritten */
const UNWRITTEN =
  "plover could not write an audit entry. The entry is in the plover.audit log line of the same trace";

const stored = (entry: AuditEntry): Effect.Effect<void> =>
  AuditSink.pipe(
    Effect.flatMap((sink) => sink(entry)),
    Effect.interruptible,
    Effect.timeout(LONGEST_WRITE),
    Effect.catchCause((cause) => Effect.logError(UNWRITTEN, cause)),
  );

const written = (ended: Ended): Effect.Effect<void> =>
  entryOf(ended).pipe(
    Effect.tap((entry) =>
      Effect.logInfo("plover.audit").pipe(Effect.annotateLogs({ ...entry }), unsampled),
    ),
    Effect.flatMap(stored),
  );

const endWritten =
  ({ command, args, schema, principal }: AuditedCall) =>
  <Value, Failure>(exit: Exit.Exit<Value, Failure>): Effect.Effect<void> =>
    written({
      actor: actorOf(principal),
      command,
      args: redactBySchema(schema)(args),
      outcome: outcomeOf(exit),
    });

/** @internal */
export const audited =
  (call: AuditedCall) =>
  <Value, Failure, Needs>(
    run: Effect.Effect<Value, Failure, Needs>,
  ): Effect.Effect<Value, Failure, Needs> =>
    run.pipe(Effect.onExit(endWritten(call)));

/** @internal */
export const auditedStream =
  (call: AuditedCall) =>
  <Value, Failure, Needs>(
    run: Stream.Stream<Value, Failure, Needs>,
  ): Stream.Stream<Value, Failure, Needs> =>
    run.pipe(Stream.onExit(endWritten(call)));

/** @hime5 plover.audit-log.no-args */
const NO_ARGS = {};

/** @internal */
export const refusalAudited = (command: string, principal: Principal): Effect.Effect<void> =>
  written({
    actor: actorOf(Option.some(principal)),
    command,
    args: NO_ARGS,
    outcome: "refused",
  });
