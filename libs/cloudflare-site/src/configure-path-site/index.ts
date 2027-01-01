import { siteOgImage } from "@r_masseater/og-card/vite";
import { plover } from "@r_masseater/plover/vite";
import type { PluginOption, UserConfig } from "vite-plus";

import { portfolio } from "#/describe-portfolio/index.ts";
import { alchemyTasks, deployCheckedBy, servesPage } from "#/run-owner-site/index.ts";

import { pathSiteTheme } from "./path-site-theme.ts";

/** @stability experimental */
export { pathSiteTheme, pathSiteThemeWith } from "./path-site-theme.ts";

type SiteOgImage = Parameters<typeof siteOgImage>[0];

/** @hime5 cloudflare-site.path-site-config.og-title */
const OG_TITLE = 'property="og:title"';

/** @hime5 cloudflare-site.path-site-config.paper-card */
const PAPER_CARD = {
  paper: "#ffffff",
  ink: "#202122",
  subtle: "#54595d",
  ornament: "rule",
} as const;

type PathSiteTheme = NonNullable<NonNullable<Parameters<typeof plover>[0]>["theme"]>;

/** @hime5 cloudflare-site.path-site-config.config */
type PathSiteConfig = Readonly<{
  basePath: `/${string}`;
  name: string;
  indexed: boolean;
  routes: readonly `/${string}`[];
  theme?: PathSiteTheme;
  card: Pick<SiteOgImage, "description" | "face"> &
    Partial<Pick<SiteOgImage, "paper" | "ink" | "subtle" | "ornament">>;
  plugins?: readonly PluginOption[];
}>;

/** @stability experimental */
export const pathSiteConfig = ({
  basePath,
  name,
  indexed,
  routes,
  theme = pathSiteTheme(),
  card,
  plugins = [],
}: PathSiteConfig): UserConfig => ({
  base: `${basePath}/`,
  run: {
    tasks: {
      ...alchemyTasks(),
      "deploy:production": deployCheckedBy({
        stage: "production",
        checks: [servesPage({ url: `${portfolio().url}${basePath}/`, marker: OG_TITLE })],
      }),
    },
  },
  test: { include: ["src/**/*.test.ts"] },
  plugins: [
    plover({
      name,
      theme,
      visibility: { origin: portfolio().url, image: `${basePath}/og.png`, indexed, routes },
      optOut: { login: "A public site, where nobody signs in" },
    }),
    ...plugins,
    siteOgImage({
      ...PAPER_CARD,
      ...card,
      name,
      host: `${new URL(portfolio().url).host}${basePath}`,
    }),
  ],
});
