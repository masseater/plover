import type { Schema } from "effect";
import { Command as EffectCommand } from "effect/ui";
import type { Component } from "effect/ui";

import { guarded } from "./access.ts";
import type { AccessPolicy } from "./access.ts";
import type { Confirmation } from "./confirmation.ts";
import { keyed } from "./keyed.ts";
import type { NoArgs } from "./keyed.ts";
import type { Limits } from "./limits.ts";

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

function Service<Self>(): {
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
      readonly writes?: undefined;
    },
  ): EffectCommand.Service<Self, string, EffectCommand.ArgsOf<In>, Success, true, Error, Group>;
};
function Service<Self>(): (...given: readonly never[]) => unknown {
  return guarded(keyed("Command.Service", EffectCommand.Service<Self>()));
}

/**
 * @hime5 plover.command.command
 * @stability experimental
 */
export const Command = { Service } as const;
