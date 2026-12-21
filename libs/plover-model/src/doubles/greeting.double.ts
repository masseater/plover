import { Effect, Schema } from "effect";
import { Query } from "effect/ui";

import { Greeter } from "./greeter.double.ts";

/** @stability experimental */
export class Greeting extends Query.Service<Greeting>()("Greeting", {
  success: Schema.String,
  staleTime: 0,
}) {}

/**
 * @hime5 plover.greeting.double.greeting-live
 * @stability experimental
 */
export const GreetingLive = Greeting.toLayer(
  Effect.gen(function* build() {
    const { name } = yield* Greeter;
    return (): Effect.Effect<string> => Effect.succeed(`hello ${name}`);
  }),
);
