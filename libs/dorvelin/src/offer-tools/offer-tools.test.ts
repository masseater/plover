import { layer } from "@effect/vitest";
import { Effect, Layer, MutableRef, Option, pipe } from "effect";
import { expect } from "vite-plus/test";

import { offerTools } from "./offer-tools.ts";

/** @hime5 dorvelin.offer-tools.test.offered */
interface Offered {
  readonly tool: Readonly<{ name: string; execute: (input: unknown) => Promise<unknown> }>;
  readonly signal: AbortSignal;
}

/** @hime5 dorvelin.offer-tools.test.offers */
const OFFERS = MutableRef.make(Option.none<Offered>());

/** @hime5 dorvelin.offer-tools.test.refusing */
const REFUSING = MutableRef.make(false);

const registerTool = (
  tool: Offered["tool"],
  { signal }: Readonly<{ signal: AbortSignal }>,
): Promise<void> => {
  if (MutableRef.get(REFUSING)) {
    return Promise.reject(new Error("this name is taken"));
  }
  MutableRef.set(OFFERS, Option.some({ tool, signal }));
  return Promise.resolve();
};

/** @hime5 dorvelin.offer-tools.test.echo */
const ECHO = {
  name: "echo",
  description: "Say it again.",
  inputSchema: {},
  annotations: { readOnlyHint: true, consequentialHint: false },
  run: (input: unknown): Effect.Effect<unknown> => Effect.succeed(input),
};

/** @hime5 dorvelin.offer-tools.test.browser */
const browser = Layer.effectDiscard(
  Effect.acquireRelease(
    Effect.sync(() =>
      Reflect.defineProperty(globalThis, "document", {
        value: { modelContext: { registerTool } },
        configurable: true,
      }),
    ),
    () => Effect.sync(() => Reflect.deleteProperty(globalThis, "document")),
  ),
);

layer(browser)("offering tools to the browser", (it) => {
  it.effect("runs a tool while the scope is open and takes it back afterwards", () =>
    Effect.gen(function* offers() {
      const { tool, signal, open } = yield* offerTools([ECHO]).pipe(
        Effect.andThen(Effect.suspend(() => pipe(MutableRef.get(OFFERS), Effect.fromOption))),
        Effect.map((offered) => ({ ...offered, open: !offered.signal.aborted })),
        Effect.scoped,
      );
      const said = yield* Effect.promise(() => tool.execute("again"));

      expect([tool.name, open, said, signal.aborted]).toStrictEqual(["echo", true, "again", true]);
    }),
  );

  it.effect("goes on when the browser refuses a tool", () =>
    Effect.gen(function* refused() {
      MutableRef.set(REFUSING, true);
      const done = yield* Effect.scoped(offerTools([ECHO])).pipe(Effect.as("done"));

      expect(done).toBe("done");
    }),
  );
});
