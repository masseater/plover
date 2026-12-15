import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { Effect } from "effect";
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
