import { Command } from "@effect/ui";
import { Effect, Schema, String as Str } from "effect";

/** @stability experimental */
export class Add extends Command.Service<Add>()("plover/doubles/Add", {
  args: { title: Schema.String },
  success: Schema.String,
}) {}

/** @stability experimental */
export const AddLive = Add.toLayer(
  Effect.succeed(({ title }: Readonly<{ title: string }>) =>
    Effect.succeed(Str.toUpperCase(title)),
  ),
);
