import { Confirmer, trackedByToast } from "@r_masseater/dorvelin";
import { Boolean as Bool, Effect, Schema, pipe } from "effect";
import { Command, UiSchema } from "effect/ui";
import { Toaster } from "effect/ui/kit";

/**
 * @hime5 plover-todo.parts.message
 * @internal
 */
export const PartMessage = UiSchema.TaggedEnum({
  AskedClear: {},
  Answered: { said: Schema.String },
  TypedKey: { apiKey: Schema.Redacted(Schema.String) },
});

/** @internal */
export type Message = typeof PartMessage.Type;

/** @internal */
export class ClearEverything extends Command.Service<ClearEverything>()(
  "plover-todo/parts/clear-everything",
  { args: {}, success: PartMessage },
) {}

/**
 * @hime5 plover-todo.parts.clearing
 * @internal
 */
export const clearing = ClearEverything.toLayer(
  Effect.gen(function* clears() {
    const confirmer = yield* Confirmer;
    const toaster = yield* Toaster;
    const cleared = pipe(
      Effect.sleep("150 millis"),
      trackedByToast({
        id: "clear",
        pending: { title: "Clearing" },
        success: () => ({ title: "Cleared" }),
        failure: () => ({ title: "Not cleared" }),
      }),
      Effect.as(PartMessage.Answered({ said: "cleared" })),
      Effect.provideService(Toaster, toaster),
    );
    return (): Effect.Effect<Message> =>
      pipe(
        confirmer.ask({ title: "Clear everything?", confirm: "Clear", destructive: true }),
        Effect.flatMap(
          Bool.match({
            onFalse: () => Effect.succeed(PartMessage.Answered({ said: "kept" })),
            onTrue: () => cleared,
          }),
        ),
      );
  }),
);
