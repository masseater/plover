import { Array as Arr, Context, Effect, Layer, Schema, pipe } from "effect";
import type { Scope } from "effect";
import { chromium } from "playwright-core";
import type { BrowserContext, Page } from "playwright-core";
import { build } from "vite-plus";

/** @hime5 dorvelin.stage.root */
const ROOT = new URL("../../", import.meta.url).pathname;

/** @hime5 dorvelin.stage.blank-page */
const PAGE =
  "<!doctype html><html lang=en><head><title>Stage</title><style>a{display:inline-block}a,button,input{min-width:24px;min-height:24px}</style></head><body></body></html>";

/** @hime5 dorvelin.stage.global-name */
const GLOBAL = "stage";

/** @hime5 dorvelin.stage.chunk */
const Chunk = Schema.Struct({ code: Schema.optional(Schema.String) });

/** @hime5 dorvelin.stage.built */
const Built = Schema.Array(Schema.Struct({ output: Schema.Array(Chunk) }));

/** @hime5 dorvelin.stage.decode-built */
const decodeBuilt = Schema.decodeUnknownEffect(Built);

/** @hime5 dorvelin.stage.bundled */
const bundled = pipe(
  Effect.promise(() =>
    build({
      configFile: false,
      root: ROOT,
      logLevel: "error",
      build: {
        write: false,
        minify: false,
        lib: { entry: "src/test/browser.ts", formats: ["iife"], name: GLOBAL },
      },
    }),
  ),
  Effect.map(Arr.ensure),
  Effect.flatMap(decodeBuilt),
  Effect.map((built) =>
    pipe(
      built,
      Arr.flatMap(({ output }) => output),
      Arr.map(({ code = "" }) => code),
      Arr.join("\n"),
    ),
  ),
  Effect.orDie,
);

/** @hime5 dorvelin.stage.launched */
const launched = Effect.acquireRelease(
  Effect.promise(() => chromium.launch({ channel: "chrome" })),
  (browser) => Effect.promise(() => browser.close()),
).pipe(Effect.flatMap((browser) => Effect.promise(() => browser.newContext())));

/** @internal */
export class StageBrowser extends Context.Service<
  StageBrowser,
  { readonly browser: BrowserContext; readonly script: string }
>()("@r_masseater/dorvelin/test/stage-page/StageBrowser") {}

/**
 * @hime5 dorvelin.stage.layer
 * @internal
 */
export const stageBrowser = Layer.effect(
  StageBrowser,
  pipe(
    Effect.all([launched, bundled], { concurrency: "unbounded" }),
    Effect.map(([browser, script]) => StageBrowser.of({ browser, script })),
  ),
);

/** @hime5 dorvelin.stage.args */
const Args = pipe(Schema.Array(Schema.Unknown), Schema.fromJsonString);

/** @internal */
export const told = (
  page: Page,
  name: string,
  args: readonly unknown[] = [],
): Effect.Effect<unknown> =>
  pipe(
    Schema.encodeEffect(Args)(args),
    Effect.flatMap((json) => Effect.promise(() => page.evaluate(`${GLOBAL}.${name}(...${json})`))),
    Effect.orDie,
  );

/** @internal */
export const staged = (scene: string): Effect.Effect<Page, never, StageBrowser | Scope.Scope> =>
  Effect.gen(function* stage() {
    const { browser, script } = yield* StageBrowser;
    const page = yield* Effect.acquireRelease(
      Effect.promise(() => browser.newPage()),
      (opened) => Effect.promise(() => opened.close()),
    );
    yield* Effect.promise(() => page.setContent(PAGE));
    yield* Effect.promise(() => page.addScriptTag({ content: script }));
    yield* told(page, "open", [scene]);
    return page;
  });
