import { Option, Record as Rec } from "effect";

/** @hime5 cloudflare-site.portfolio.x-user */
const X_USER = "r_masseater";

/** @hime5 cloudflare-site.portfolio.url */
const URL_OF_SITE = "https://masseater.dev";

/** @hime5 cloudflare-site.portfolio.external-sections */
const EXTERNAL_SECTIONS: Readonly<Record<string, string>> = {
  sloppedia: `${URL_OF_SITE}/sloppedia/`,
  nikogori: `${URL_OF_SITE}/nikogori/`,
  "ai-produced": `${URL_OF_SITE}/ai-produced/`,
};

/** @hime5 cloudflare-site.portfolio.portfolio */
const PORTFOLIO = {
  url: URL_OF_SITE,
  name: "masseater",
  xUser: X_USER,
  links: [
    { label: "GitHub", href: "https://github.com/masseater" },
    { label: "X", href: `https://x.com/${X_USER}` },
    { label: "Zenn", href: "https://zenn.dev/masseater" },
  ],
  sections: {
    projects: "Projects",
    blogs: "Blogs",
    slog: "Slog",
    sloppedia: "Sloppedia",
    nikogori: "Nikogori",
    "ai-produced": "AI Produced",
  },
  externalSections: EXTERNAL_SECTIONS,
  traces: { path: "/otlp/v1/traces", service: "masseater-dev-web" },
} as const;

/** @stability experimental */
export const portfolio = (): typeof PORTFOLIO => PORTFOLIO;

/** @stability experimental */
export const tracesUrl = (page: string): string => new URL(PORTFOLIO.traces.path, page).href;

/** @stability experimental */
export const sectionUrl = (category: string): string =>
  Option.getOrElse(
    Rec.get(PORTFOLIO.externalSections, category),
    () => `${PORTFOLIO.url}/${category}/`,
  );
