import { fileURLToPath } from "node:url";

import { defaultTheme } from "@r_masseater/plover-theme/define-theme";
import { Effect, FileSystem, Option, String as Str } from "effect";
import { expect, test } from "vite-plus/test";

import { nodeServices } from "#/node-services.ts";
import { PACKAGE_URL } from "#/package-url.ts";

import { fontFileOf, fontsInstalled } from "./font-packages.ts";

test("an app without the packages of its fonts is told the command that installs them", () =>
  Effect.gen(function* missing() {
    const fs = yield* FileSystem.FileSystem;
    const root = yield* fs.makeTempDirectoryScoped();
    const theme = defaultTheme();
    const { message } = yield* Effect.flip(
      fontsInstalled(root, { ...theme, fonts: { ...theme.fonts, body: "biz-udpgothic" } }),
    );

    expect(message).toBe(
      "src/theme.ts [plover/theme/fonts] The theme picks fonts whose packages the app has not installed. Run: vp add -D @fontsource/biz-udpgothic @expo-google-fonts/biz-udpgothic",
    );
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

test("a file of a font package is found from the app", () =>
  Effect.gen(function* found() {
    const root = fileURLToPath(PACKAGE_URL);
    const file = yield* fontFileOf(root)("@fontsource/dotgothic16/400.css");

    expect(Option.exists(file, Str.endsWith("dotgothic16/400.css"))).toBe(true);
  }).pipe(Effect.provide(nodeServices), Effect.runPromise));
