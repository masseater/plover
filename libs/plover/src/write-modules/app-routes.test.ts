import { Array as Arr, Effect, Option, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { parseSource } from "#/parse-source/index.ts";

import { routesIn } from "./app-routes.ts";
import type { LayerExport } from "./codegen.ts";

const routesOf = (...code: readonly string[]): Effect.Effect<Option.Option<LayerExport>> =>
  parseSource(
    "app.ts",
    pipe(['import { pages } from "@r_masseater/plover";', ...code], Arr.join("\n")),
  ).pipe(Effect.map(({ program }) => routesIn(program)));

/** @hime5 plover.app-routes.test.app */
const APP = "export const app = pages(AppRoute, {});";

const foundIn = (source: string): Effect.Effect<Option.Option<LayerExport>> =>
  routesOf(source, APP);

test("the routes of an app are the value that it passes to pages, wherever that value lives", () =>
  Effect.gen(function* found() {
    const sources = [
      'import { AppRoute } from "#/routes.ts";',
      'import { All as AppRoute } from "./routes.ts";',
      'import AppRoute from "#/routes.ts";',
      "export const AppRoute = made();",
    ];
    const routes = yield* Effect.forEach(sources, foundIn, { concurrency: 1 });

    expect(Arr.getSomes(routes)).toStrictEqual([
      { file: "#/routes.ts", name: "AppRoute" },
      { file: "./routes.ts", name: "All" },
      { file: "#/routes.ts", name: "default" },
      { file: "./app.ts", name: "AppRoute" },
    ]);
  }).pipe(Effect.runPromise));

test("routes that no other file can name are not found", () =>
  Effect.gen(function* hidden() {
    const unexported = yield* foundIn("const AppRoute = made();");
    const inline = yield* routesOf("export const app = pages(made(), {});");

    expect([unexported, inline]).toStrictEqual([Option.none(), Option.none()]);
  }).pipe(Effect.runPromise));
