import { Context } from "effect";
import type { Data, Effect, Option, Stream } from "effect";

import type { LocalizedText } from "#/i18n/index.ts";

/**
 * @hime5 plover.command-notices.outcome
 * @internal
 */
export type CommandOutcome = Data.TaggedEnum<{
  Succeeded: { readonly key: string; readonly text: Option.Option<LocalizedText> };
  Failed: {
    readonly key: string;
    readonly text: Option.Option<LocalizedText>;
    readonly traceId: Option.Option<string>;
  };
}>;

/** @internal */
export class CommandNotices extends Context.Service<
  CommandNotices,
  {
    readonly tell: (outcome: CommandOutcome) => Effect.Effect<void>;
    readonly told: Stream.Stream<CommandOutcome>;
  }
>()("@r_masseater/plover-model/command-notices/command-notices/CommandNotices") {}
