import { Effect, Schema, String as Str } from "effect";
import { Command } from "effect/ui";

import { Catalog } from "./catalog.double.ts";
import { Greeting } from "./greeting.double.ts";

/** @stability experimental */
export class Add extends Command.Service<Add>()("Add", {
  args: { title: Schema.String },
  success: Schema.String,
  invalidates: ({ title }) => [Greeting, Catalog.entry({ shelf: title })],
}) {}

/**
 * @hime5 plover.add.double.add-live
 * @stability experimental
 */
export const AddLive = Add.toLayer(
  Effect.succeed(({ title }: Readonly<{ title: string }>) =>
    Effect.succeed(Str.toUpperCase(title)),
  ),
);
