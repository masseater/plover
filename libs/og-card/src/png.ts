import { Resvg } from "@resvg/resvg-js";
import { Effect } from "effect";
import type { ReactNode } from "react";
import satori from "satori";
import type { Font } from "satori";

import { OG_IMAGE } from "#/config/index.ts";

/** @hime5 og-card.png.drawing */
export type Drawing = Readonly<{ fonts: readonly Font[]; element: ReactNode }>;

export const renderPng = ({ fonts, element }: Drawing): Effect.Effect<Uint8Array> =>
  Effect.promise(() =>
    satori(element, { width: OG_IMAGE.width, height: OG_IMAGE.height, fonts: [...fonts] }),
  ).pipe(Effect.map((svg) => new Resvg(svg).render().asPng()));
