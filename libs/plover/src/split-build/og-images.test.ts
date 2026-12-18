import { defaultMaxListeners } from "node:events";

import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { Array as Arr, Effect } from "effect";
import { expect, test } from "vite-plus/test";

import { ogRenderer } from "./og-images.ts";

/** @hime5 plover.og-images.test.png-signature */
const PNG_SIGNATURE = { from: 1, text: "PNG" } as const;

/** @hime5 plover.og-images.test.page */
const PAGE = '<title>日本語のページ | Site</title><meta name="description" content="説明">';

test("a page's OGP image carries its title and description, drawn on worker threads", () =>
  Effect.gen(function* rendered() {
    const render = yield* ogRenderer;
    const [blank, page] = yield* Effect.all([render("<title></title>"), render(PAGE)], {
      concurrency: "unbounded",
    });

    const signature = page.subarray(
      PNG_SIGNATURE.from,
      PNG_SIGNATURE.from + PNG_SIGNATURE.text.length,
    );

    expect(new TextDecoder().decode(signature)).toBe(PNG_SIGNATURE.text);
    expect(page.length).toBeGreaterThan(blank.length);
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));

/** @hime5 plover.og-images.test.one-more */
const ONE_MORE = 1;

/** @hime5 plover.og-images.test.many */
const MANY = defaultMaxListeners + ONE_MORE;

test("drawing many images leaves no listener behind on the workers", () =>
  Effect.gen(function* rendered() {
    const warnings: string[] = [];
    const noted = (warning: Error): void => {
      warnings.push(warning.name);
    };
    process.on("warning", noted);
    const render = yield* ogRenderer;
    yield* Effect.forEach(
      Arr.makeBy(MANY, () => PAGE),
      render,
      { concurrency: 1, discard: true },
    );
    yield* Effect.yieldNow;
    process.off("warning", noted);

    expect(warnings).toStrictEqual([]);
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));
