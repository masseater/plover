import { Effect, Schema } from "effect";
import { Command } from "effect/ui";

/** @hime5 plover.fire.double.fired */
export const fired: string[] = [];

/** @stability experimental */
export class Fire extends Command.Service<Fire>()("Fire", {
  args: { title: Schema.String },
}) {}

/**
 * @hime5 plover.fire.double.fire-live
 * @stability experimental
 */
export const FireLive = Fire.toLayer(
  Effect.succeed(({ title }: Readonly<{ title: string }>) =>
    Effect.sync(() => {
      fired.push(title);
    }),
  ),
);
