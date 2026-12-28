import { Resvg } from "@resvg/resvg-js";
import { Effect } from "effect";
import satori from "satori";
import type { Font } from "satori";

import { OG_IMAGE } from "#/config/index.ts";

/** @hime5 og-card.png.style */
export type Style = Readonly<Record<string, string | number>>;

/** @hime5 og-card.png.picture */
export type Picture = Readonly<{
  type: "img";
  props: Readonly<{ src: string; width: number; height: number; style: Style }>;
}>;

/** @hime5 og-card.png.block */
export type Block = Readonly<{
  type: "div";
  props: Readonly<{ style: Style; children: readonly (Block | Picture | string)[] }>;
}>;

export const block = (style: Style, ...children: readonly (Block | Picture | string)[]): Block => ({
  type: "div",
  props: { style, children },
});

export const picture = (props: Picture["props"]): Picture => ({ type: "img", props });

/** @hime5 og-card.png.drawing */
export type Drawing = Readonly<{ fonts: readonly Font[]; element: Block }>;

export const renderPng = ({ fonts, element }: Drawing): Effect.Effect<Uint8Array> =>
  Effect.promise(() =>
    satori(element, { width: OG_IMAGE.width, height: OG_IMAGE.height, fonts: [...fonts] }),
  ).pipe(Effect.map((svg) => new Resvg(svg).render().asPng()));
