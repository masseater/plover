import type { Schema } from "effect";
import { Command as EffectCommand } from "effect/ui";
import type { Component } from "effect/ui";

import { keyed } from "./keyed.ts";
import type { NoArgs } from "./keyed.ts";

function Service<Self>(): {
  <
    const In extends EffectCommand.ArgsInput = NoArgs,
    Success extends Schema.Top = Component.NoopSchema,
    Error extends Schema.Top = Schema.Never,
    const Group extends EffectCommand.GroupField<In> = never,
  >(
    options?: EffectCommand.Service.Options<In, Success, Error, Group> & {
      readonly stream?: false | undefined;
    },
  ): EffectCommand.Service<Self, string, EffectCommand.ArgsOf<In>, Success, false, Error, Group>;
  <
    const In extends EffectCommand.ArgsInput = NoArgs,
    Success extends Schema.Top = Component.NoopSchema,
    Error extends Schema.Top = Schema.Never,
    const Group extends EffectCommand.GroupField<In> = never,
  >(
    options: EffectCommand.Service.Options<In, Success, Error, Group> & {
      readonly stream: true;
      readonly writes?: undefined;
    },
  ): EffectCommand.Service<Self, string, EffectCommand.ArgsOf<In>, Success, true, Error, Group>;
};
function Service<Self>(): (...given: readonly never[]) => unknown {
  return keyed("Command.Service", EffectCommand.Service<Self>());
}

/**
 * @hime5 plover.command.command
 * @stability experimental
 */
export const Command = { Service } as const;
