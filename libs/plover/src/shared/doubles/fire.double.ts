import { Command } from "@effect/ui";
import { Effect, Schema } from "effect";

export const fired: string[] = [];

/** @stability experimental */
export class Fire extends Command.Service<Fire>()("plover/doubles/Fire", {
  args: { title: Schema.String },
}) {}

/** @stability experimental */
export const FireLive = Fire.toLayer(
  Effect.succeed(({ title }: Readonly<{ title: string }>) =>
    Effect.sync(() => {
      fired.push(title);
    }),
  ),
);
