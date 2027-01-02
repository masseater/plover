import { layerWin32 } from "@effect/platform-node-shared/NodePath";
import { Effect, Path } from "effect";
import { expect, test } from "vite-plus/test";

import { rootFile } from "./app-files.ts";

test("a file of the app is named as Vite names it, also on Windows", () =>
  Effect.gen(function* named() {
    const path = yield* Path.Path;

    expect(rootFile("C:/work/app", "src/app.ts")(path)).toBe("C:/work/app/src/app.ts");
  }).pipe(Effect.provide(layerWin32), Effect.runPromise));
