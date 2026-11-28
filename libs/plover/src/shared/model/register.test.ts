import { Query } from "@effect/ui";
import { Effect, Schema } from "effect";
import { expect, expectTypeOf, test } from "vite-plus/test";

import { Greeter } from "./register.test.support.ts";
import type { Needs, Remote, ServerLayer, ServerOut } from "./register.ts";

class Greeting extends Query.Service<Greeting>()(
  "@masseater.dev/plover/shared/model/register.test/Greeting",
  { success: Schema.String, staleTime: 0 },
) {}

const GreetingLive = Greeting.toLayer(
  Effect.gen(function* build() {
    const { name } = yield* Greeter;
    return (): Effect.Effect<string> => Effect.succeed(`hello ${name}`);
  }),
);

declare module "./register.ts" {
  interface Register {
    readonly remote: typeof Greeting;
    readonly server: typeof GreetingLive;
  }
}

test("a registered query is what the browser calls, and the Worker only provides what its server layer needs", () => {
  expectTypeOf<Remote>().toEqualTypeOf<Greeting>();
  expectTypeOf<ServerLayer>().toEqualTypeOf<typeof GreetingLive>();
  expectTypeOf<ServerOut>().toEqualTypeOf<Greeting>();
  expectTypeOf<Needs>().toEqualTypeOf<Greeter>();
  expect(Greeting.key).toBe("@masseater.dev/plover/shared/model/register.test/Greeting");
});
