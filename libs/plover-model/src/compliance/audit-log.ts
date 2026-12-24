import { Context, DateTime, Effect, Exit, Option, pipe } from "effect";
import type { Schema } from "effect";

import { Principals } from "#/access.ts";
import type { Principal } from "#/access.ts";
import { redactBySchema } from "#/data-class.ts";
import { unsampled } from "#/unsampled.ts";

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
  readonly outcome: "succeeded" | "failed" | "died";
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

const actorOf = (principal: Option.Option<Principal>): string =>
  pipe(
    principal,
    Option.map(
      Principals.match({
        Anonymous: () => "anonymous",
        Person: ({ email }) => email,
        Owner: () => "owner",
      }),
    ),
    Option.getOrElse(() => "anonymous"),
  );

const outcomeOf = <Value, Failure>(exit: Exit.Exit<Value, Failure>): AuditEntry["outcome"] => {
  if (Exit.isSuccess(exit)) {
    return "succeeded";
  }
  if (Exit.hasDies(exit)) {
    return "died";
  }
  return "failed";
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

const entryOf =
  ({ command, args, schema, principal }: AuditedCall) =>
  <Value, Failure>(exit: Exit.Exit<Value, Failure>): Effect.Effect<AuditEntry> =>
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
        actor: actorOf(principal),
        command,
        args: redactBySchema(schema)(args),
        outcome: outcomeOf(exit),
      };
    });

/** @internal */
export const audited =
  (call: AuditedCall) =>
  <Value, Failure, Needs>(
    run: Effect.Effect<Value, Failure, Needs>,
  ): Effect.Effect<Value, Failure, Needs> =>
    run.pipe(
      Effect.onExit((exit) =>
        entryOf(call)(exit).pipe(
          Effect.tap((entry) =>
            Effect.logInfo("plover.audit").pipe(Effect.annotateLogs({ ...entry }), unsampled),
          ),
          Effect.flatMap((entry) =>
            Effect.gen(function* recorded() {
              const sink = yield* AuditSink;
              yield* sink(entry);
            }),
          ),
        ),
      ),
    );
