import { AccessDenied } from "@r_masseater/plover-model/access";
import type { Remote } from "@r_masseater/plover-model/app-definition";
import { LimitExceeded } from "@r_masseater/plover-model/limits";
import {
  SERVICE_SHAPE,
  jsonOf,
  jsonText,
  supportedShape,
} from "@r_masseater/plover-model/remote-service";
import type { RemoteService } from "@r_masseater/plover-model/remote-service";
import { sha256Of } from "@r_masseater/quinvaro";
import { Cause, Effect, Exit, Option, Schema, pipe } from "effect";
import { Component } from "effect/ui";

import { INTERNAL, refusalOf, RepeatRefused } from "#/hide-defects/index.ts";

/** @hime5 plover.command-record.ended */
const Ended = Schema.TaggedUnion({
  Succeeded: { value: Schema.String },
  Failed: { error: Schema.String },
  Refused: { refusal: Schema.Union([AccessDenied, LimitExceeded, RepeatRefused]) },
  Died: {},
});

/** @hime5 plover.command-record.command-record */
const CommandRecord = Schema.Struct({ digest: Schema.String, ended: Ended });

/** @hime5 plover.command-record.most-bytes */
const MOST_BYTES = 1_500_000;

/** @hime5 plover.command-record.nothing */
const NOTHING = "";

/** @internal */
export type CommandService<Value, Failure> = Pick<
  RemoteService<Remote, Value, Failure>,
  "key" | "args" | "success" | "error"
>;

const isSilent = <Value, Failure>(service: CommandService<Value, Failure>): boolean =>
  supportedShape(service) === SERVICE_SHAPE.silent;

const succeeded = <Value, Failure>(
  service: CommandService<Value, Failure>,
  value: Value,
): Effect.Effect<typeof Ended.Type> => {
  if (isSilent(service)) {
    return Effect.succeed(Ended.cases.Succeeded.make({ value: NOTHING }));
  }
  return jsonText(service.success)(value).pipe(
    Effect.map((text) => Ended.cases.Succeeded.make({ value: text })),
  );
};

const died = (cause: Cause.Cause<unknown>): typeof Ended.Type =>
  pipe(
    refusalOf(cause),
    Option.match({
      onNone: () => Ended.cases.Died.make({}),
      onSome: (refusal) => Ended.cases.Refused.make({ refusal }),
    }),
  );

const failed =
  <Value, Failure>(service: CommandService<Value, Failure>) =>
  (cause: Cause.Cause<Failure>): Effect.Effect<typeof Ended.Type> =>
    pipe(
      Cause.findErrorOption(cause),
      Option.match({
        onNone: () => cause.pipe(died, Effect.succeed),
        onSome: (error) =>
          jsonText(service.error)(error).pipe(
            Effect.map((text) => Ended.cases.Failed.make({ error: text })),
          ),
      }),
    );

const bounded =
  (digest: string) =>
  (record: string): Effect.Effect<string> => {
    if (new TextEncoder().encode(record).byteLength <= MOST_BYTES) {
      return Effect.succeed(record);
    }
    const refusal = RepeatRefused.make({ reason: "unrepeatable" });
    return jsonText(CommandRecord)({ digest, ended: Ended.cases.Refused.make({ refusal }) });
  };

/** @internal */
export const argsDigest = <Value, Failure>(
  service: CommandService<Value, Failure>,
  args: unknown,
): Effect.Effect<string> => jsonText(service.args)(args).pipe(Effect.flatMap(sha256Of));

/** @hime5 plover.command-record.unmarked */
const UNMARKED = "plover could not mark a command, so it did not run it";

/** @internal */
export const unmarked = (lost: unknown): Effect.Effect<never> => {
  const refusal = RepeatRefused.make({ reason: "unmarked" });
  return Effect.logError(UNMARKED, lost).pipe(Effect.andThen(Effect.die(refusal)));
};

/** @internal */
export const recordedAs =
  <Value, Failure>(service: CommandService<Value, Failure>, digest: string) =>
  (exit: Exit.Exit<Value, Failure>): Effect.Effect<Option.Option<string>> =>
    Effect.suspend(() =>
      Exit.match(exit, {
        onFailure: failed(service),
        onSuccess: (value) => succeeded(service, value),
      }),
    ).pipe(
      Effect.catchCause((cause) => cause.pipe(died, Effect.succeed)),
      Effect.flatMap((ended) => jsonText(CommandRecord)({ digest, ended })),
      Effect.flatMap(bounded(digest)),
      Effect.asSome,
    );

const valueOf =
  <Value, Failure>(service: CommandService<Value, Failure>) =>
  (text: string): Effect.Effect<Value> => {
    if (isSilent(service)) {
      return Schema.decodeUnknownEffect(Schema.toType(service.success))(Component.noop).pipe(
        Effect.orDie,
      );
    }
    return Schema.decodeEffect(jsonOf(service.success))(text).pipe(Effect.orDie);
  };

const errorOf =
  <Value, Failure>(service: CommandService<Value, Failure>) =>
  (text: string): Effect.Effect<never, Failure> =>
    Schema.decodeEffect(jsonOf(service.error))(text).pipe(Effect.orDie, Effect.flip);

const endedAgain =
  <Value, Failure>(service: CommandService<Value, Failure>) =>
  (ended: typeof Ended.Type): Effect.Effect<Value, Failure> =>
    Ended.match(ended, {
      Succeeded: ({ value }) => valueOf(service)(value),
      Failed: ({ error }) => errorOf(service)(error),
      Refused: ({ refusal }) => Effect.die(refusal),
      Died: () => Effect.die(INTERNAL),
    });

/** @internal */
export const repeated =
  <Value, Failure>(service: CommandService<Value, Failure>, digest: string) =>
  (record: string): Effect.Effect<Value, Failure> =>
    Schema.decodeEffect(jsonOf(CommandRecord))(record).pipe(
      Effect.orDie,
      Effect.flatMap((found) => {
        if (found.digest !== digest) {
          return Effect.die(RepeatRefused.make({ reason: "mismatch" }));
        }
        return endedAgain(service)(found.ended);
      }),
    );
