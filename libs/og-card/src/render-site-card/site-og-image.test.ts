import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { Effect, FileSystem } from "effect";
import { expect, test } from "vite-plus/test";

import type { Ornament, SiteCard } from "#/render-site-card/card.ts";

import { renderSiteCard } from "./site-og-image.ts";

/** @hime5 og-card.site-og-image.test.signature-start */
const SIGNATURE_START = 1;

/** @hime5 og-card.site-og-image.test.signature-end */
const SIGNATURE_END = 4;

/** @hime5 og-card.site-og-image.test.width-offset */
const WIDTH_OFFSET = 16;

/** @hime5 og-card.site-og-image.test.height-offset */
const HEIGHT_OFFSET = 20;

/** @hime5 og-card.site-og-image.test.width */
const WIDTH = 1200;

/** @hime5 og-card.site-og-image.test.height */
const HEIGHT = 630;

const readFile = (path: string): Promise<Uint8Array> =>
  Effect.runPromise(
    Effect.gen(function* read() {
      const fs = yield* FileSystem.FileSystem;
      return yield* fs.readFile(path);
    }).pipe(Effect.provide(nodeServices)),
  );

const cardOf = (ornament: Ornament, face: SiteCard["face"]): SiteCard => ({
  name: "Example",
  description: "説明",
  host: "example.test",
  paper: "#ffffff",
  ink: "#000000",
  subtle: "#666666",
  face,
  ornament,
});

const describePng = (png: Uint8Array): Readonly<Record<string, number | string>> => {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return {
    format: new TextDecoder().decode(png.slice(SIGNATURE_START, SIGNATURE_END)),
    width: view.getUint32(WIDTH_OFFSET),
    height: view.getUint32(HEIGHT_OFFSET),
  };
};

const drawn = (card: SiteCard): Promise<Readonly<Record<string, number | string>>> =>
  Effect.runPromise(renderSiteCard({ card, readFile }).pipe(Effect.map(describePng)));

test.each([
  ["rule", "serif"],
  ["frame", "sans"],
  ["bars", "sans"],
] as const)("%s の飾りで 1200x630 の PNG を描く", (ornament, face) =>
  expect(drawn(cardOf(ornament, face))).resolves.toStrictEqual({
    format: "PNG",
    width: WIDTH,
    height: HEIGHT,
  }),
);
