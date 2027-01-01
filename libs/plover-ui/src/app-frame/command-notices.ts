import { CommandNotices } from "@r_masseater/plover-model/command-notices";
import type { CommandOutcome } from "@r_masseater/plover-model/command-notices";
import { verbatim } from "@r_masseater/plover-model/i18n";
import { Effect, Layer, Number, Option, Predicate, PubSub, Ref, Stream, pipe } from "effect";
import { Toaster } from "effect/ui/kit";
import type { ToastData } from "effect/ui/kit";

import { frameMessages } from "./frame-messages.ts";

/** @hime5 plover.command-notices.until-closed */
const UNTIL_CLOSED = 0;

/** @hime5 plover.command-notices.none-told */
const NONE_TOLD = 0;

const referenceOf = (traceId: string): string =>
  frameMessages.text("reference", { traceId: verbatim(traceId) });

const toastOf =
  (id: string) =>
  (outcome: CommandOutcome): Option.Option<ToastData> => {
    if (Predicate.isTagged(outcome, "Succeeded")) {
      return outcome.text.pipe(Option.map((title) => ({ id, title })));
    }
    return Option.some({
      id,
      title: Option.getOrElse(outcome.text, () => frameMessages.text("commandFailed")),
      description: outcome.traceId.pipe(Option.map(referenceOf), Option.getOrUndefined),
      type: "error",
      timeout: UNTIL_CLOSED,
    });
  };

/**
 * @hime5 plover.command-notices.layer
 * @internal
 */
export const commandNoticesLayer: Layer.Layer<CommandNotices, never, Toaster> = Layer.effect(
  CommandNotices,
  Effect.gen(function* noticing() {
    const toaster = yield* Toaster;
    const outcomes = yield* PubSub.unbounded<CommandOutcome>();
    const count = yield* Ref.make(NONE_TOLD);
    const shown = (outcome: CommandOutcome): Effect.Effect<void> =>
      Ref.updateAndGet(count, Number.increment).pipe(
        Effect.map((told) => `plover/command-${told.toString()}`),
        Effect.flatMap((id) =>
          pipe(
            toastOf(id)(outcome),
            Option.match({ onNone: () => Effect.void, onSome: (toast) => toaster.add(toast) }),
          ),
        ),
      );
    return CommandNotices.of({
      tell: (outcome) =>
        PubSub.publish(outcomes, outcome).pipe(Effect.andThen(shown(outcome)), Effect.asVoid),
      told: Stream.fromPubSub(outcomes),
    });
  }),
);
