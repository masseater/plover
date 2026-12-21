import { siteOgImage } from "@r_masseater/og-card/vite";
import type { SiteOgImage } from "@r_masseater/og-card/vite";
import { plover } from "@r_masseater/plover/vite";
import type { PluginOption, UserConfig } from "vite-plus";

import { portfolio } from "#/describe-portfolio/index.ts";
import { alchemyTasks, deployCheckedBy, servesPage } from "#/run-owner-site/index.ts";

/** @hime5 cloudflare-site.path-site-config.og-title */
const OG_TITLE = 'property="og:title"';

/** @hime5 cloudflare-site.path-site-config.paper-card */
const PAPER_CARD = {
  paper: "#ffffff",
  ink: "#202122",
  subtle: "#54595d",
  ornament: "rule",
} as const;

/** @hime5 cloudflare-site.path-site-config.config */
export type PathSiteConfig = Readonly<{
  basePath: string;
  card: Pick<SiteOgImage, "name" | "description" | "face"> &
    Partial<Pick<SiteOgImage, "paper" | "ink" | "subtle" | "ornament">>;
  plugins?: readonly PluginOption[];
}>;

export const pathSiteConfig = ({ basePath, card, plugins = [] }: PathSiteConfig): UserConfig => ({
  base: `${basePath}/`,
  run: {
    tasks: {
      ...alchemyTasks,
      "deploy:production": deployCheckedBy({
        stage: "production",
        checks: [servesPage({ url: `${portfolio.url}${basePath}/`, marker: OG_TITLE })],
      }),
    },
  },
  test: { include: ["src/**/*.test.ts"] },
  plugins: [
    plover(),
    ...plugins,
    siteOgImage({ ...PAPER_CARD, ...card, host: `${new URL(portfolio.url).host}${basePath}` }),
  ],
});
