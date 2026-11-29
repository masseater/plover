import { Query } from "@effect/ui";
import { Effect, Schema } from "effect";

import { Greeter } from "./greeter.double.ts";

/** @stability experimental */
export class Greeting extends Query.Service<Greeting>()("plover/doubles/Greeting", {
  success: Schema.String,
  staleTime: 0,
}) {}

/** @stability experimental */
export const GreetingLive = Greeting.toLayer(
  Effect.gen(function* build() {
    const { name } = yield* Greeter;
    return (): Effect.Effect<string> => Effect.succeed(`hello ${name}`);
  }),
);
