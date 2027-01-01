import { Duration, Option, Predicate, Schema, pipe } from "effect";
import { Command as EffectCommand } from "effect/ui";
import type { Component } from "effect/ui";

import { guarded } from "#/access/index.ts";
import type { AccessPolicy } from "#/access/index.ts";
import { unboundedIn } from "#/bounded-text/index.ts";
import { LONGEST_COMMAND, timeoutOf } from "#/limits/index.ts";
import type { Limits, StreamLimits } from "#/limits/index.ts";

import type { Confirmation } from "./confirmation.ts";
import { keyed } from "./keyed.ts";
import type { NoArgs } from "./keyed.ts";

/**
 * @hime5 plover.command.destructive-args
 * @internal
 */
export type DestructiveArgs = Schema.Struct.Fields & { readonly confirmation: typeof Confirmation };

/** @internal */
export type Invalidates<
  In extends EffectCommand.ArgsInput,
  Success extends Schema.Top,
  Error extends Schema.Top,
  Group extends EffectCommand.GroupField<In>,
> = NonNullable<EffectCommand.Service.Options<In, Success, Error, Group>["invalidates"]>;

/** @internal */
export type GuardedOptions<
  In extends EffectCommand.ArgsInput,
  Success extends Schema.Top,
  Error extends Schema.Top,
  Group extends EffectCommand.GroupField<In>,
> = EffectCommand.Service.Options<In, Success, Error, Group> & {
  readonly access: AccessPolicy;
  readonly limits?: Limits | undefined;
  readonly invalidates: Invalidates<In, Success, Error, Group>;
};

/** @hime5 plover.command.lasting */
interface Lasting {
  readonly limits?: Limits | undefined;
  readonly stream?: boolean | undefined;
}

const unboundedArgument = (service: unknown): Option.Option<string> =>
  pipe(
    Option.liftPredicate(service, Predicate.hasProperty("args")),
    Option.map(({ args }) => args),
    Option.filter(Schema.isSchema),
    Option.flatMap(unboundedIn),
  );

const withBoundedText = (key: unknown, service: unknown): unknown =>
  Option.match(unboundedArgument(service), {
    onNone: () => service,
    onSome: (name) => {
      throw new TypeError(
        `${String(key)} takes a text of any length in its argument ${name}. Declare it as lineSchema({ max }) for one line or linesSchema({ max }) for several, so the form, the browser and the Worker refuse the same texts.`,
      );
    },
  });

const finishing =
  <Options extends Lasting>(made: (key: unknown, options: Options) => unknown) =>
  (key: unknown, options: Options): unknown => {
    const service = made(key, options);
    const { limits, stream } = options;
    const isTooLong =
      stream !== true &&
      Predicate.isNotUndefined(limits) &&
      Duration.isGreaterThan(timeoutOf(limits), LONGEST_COMMAND);
    if (isTooLong) {
      throw new TypeError(
        `${String(key)} is a command with a timeout over 30 seconds. Cloudflare stops a Worker 30 seconds after the browser leaves, so the command could end halfway. Start a workflow or send a queue message in the command, and let a query show how far it is.`,
      );
    }
    return withBoundedText(key, service);
  };

/** @stability experimental */
export function commandService<Self>(): {
  <
    const In extends EffectCommand.ArgsInput = NoArgs,
    Success extends Schema.Top = Component.NoopSchema,
    Error extends Schema.Top = Schema.Never,
    const Group extends EffectCommand.GroupField<In> = never,
  >(
    options: GuardedOptions<In, Success, Error, Group> & {
      readonly impact: "reversible";
      readonly stream?: false | undefined;
    },
  ): EffectCommand.Service<Self, string, EffectCommand.ArgsOf<In>, Success, false, Error, Group>;
  <
    const In extends DestructiveArgs,
    Success extends Schema.Top = Component.NoopSchema,
    Error extends Schema.Top = Schema.Never,
    const Group extends EffectCommand.GroupField<In> = never,
  >(
    options: GuardedOptions<In, Success, Error, Group> & {
      readonly impact: "destructive";
      readonly args: In;
      readonly stream?: false | undefined;
    },
  ): EffectCommand.Service<Self, string, EffectCommand.ArgsOf<In>, Success, false, Error, Group>;
  <
    const In extends EffectCommand.ArgsInput = NoArgs,
    Success extends Schema.Top = Component.NoopSchema,
    Error extends Schema.Top = Schema.Never,
    const Group extends EffectCommand.GroupField<In> = never,
  >(
    options: GuardedOptions<In, Success, Error, Group> & {
      readonly impact: "reversible";
      readonly stream: true;
      readonly limits?: StreamLimits | undefined;
      readonly writes?: undefined;
    },
  ): EffectCommand.Service<Self, string, EffectCommand.ArgsOf<In>, Success, true, Error, Group>;
};
export function commandService<Self>(): (...given: readonly never[]) => unknown {
  const make = EffectCommand.Service<Self>();
  return finishing(guarded(keyed("commandService", make)));
}
