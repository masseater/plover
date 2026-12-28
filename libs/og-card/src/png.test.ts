import { it } from "@effect/vitest";
import { Effect } from "effect";
import { expect } from "vite-plus/test";

import { block, picture, renderPng } from "./png.ts";

/** @hime5 og-card.png.test.red-square */
const RED_SQUARE = `data:image/svg+xml;base64,${btoa(
  '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#ff0000"/></svg>',
)}`;

/** @hime5 og-card.png.test.paper */
const PAPER = { display: "flex", width: "100%", height: "100%", backgroundColor: "#ffffff" };

it.effect("picture の画像を描き込む", () =>
  Effect.gen(function* drawBoth() {
    const blank = yield* renderPng({ fonts: [], element: block(PAPER) });
    const pictured = yield* renderPng({
      fonts: [],
      element: block(
        PAPER,
        picture({ src: RED_SQUARE, width: 400, height: 400, style: { borderRadius: 400 } }),
      ),
    });

    expect(pictured).not.toStrictEqual(blank);
  }),
);
