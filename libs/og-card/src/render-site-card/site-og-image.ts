import { Effect } from "effect";
import type { Plugin } from "vite-plus";

import { ogImageFileIn } from "#/config/index.ts";
import { loadFonts, sansFontFiles, serifFontFiles } from "#/fonts.ts";
import { renderPng } from "#/png.ts";
import { siteCardElement } from "#/render-site-card/card.ts";
import type { SiteCard } from "#/render-site-card/card.ts";

/** @hime5 og-card.site-og-image.client-environment */
const CLIENT_ENVIRONMENT = "client";

/** @hime5 og-card.site-og-image.font-files */
const fontFiles = { sans: sansFontFiles(), serif: serifFontFiles } as const;

/** @hime5 og-card.site-og-image.card-job */
export type CardJob = Readonly<{
  card: SiteCard;
  readFile: (path: string) => Promise<Uint8Array>;
}>;

export const renderSiteCard = ({ card, readFile }: CardJob): Effect.Effect<Uint8Array> =>
  loadFonts({ files: fontFiles[card.face], readFile }).pipe(
    Effect.flatMap((fonts) => renderPng({ fonts, element: siteCardElement(card) })),
  );

/** @hime5 og-card.site-og-image.site-og-image */
export type SiteOgImage = SiteCard & Readonly<{ directory?: string }>;

export const siteOgImage = ({ directory = "", ...card }: SiteOgImage): Plugin => ({
  name: "site-og-image",
  apply: "build",
  generateBundle(): Promise<void> {
    if (this.environment.name !== CLIENT_ENVIRONMENT) {
      return Promise.resolve();
    }
    const { fs } = this;
    const emitted = renderSiteCard({ card, readFile: (path) => fs.readFile(path) }).pipe(
      Effect.flatMap((png) =>
        Effect.sync(() => {
          this.emitFile({ type: "asset", fileName: ogImageFileIn(directory), source: png });
        }),
      ),
    );
    return Effect.runPromise(emitted);
  },
});
