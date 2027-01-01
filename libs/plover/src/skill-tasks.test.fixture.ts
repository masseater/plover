/** @hime5 plover.skill-tasks-fixture.reference-solution */
export const START_PLOVER_APP_REFERENCE: Readonly<Record<string, string>> = {
  "package.json": `{
  "name": "hello-plover",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": { "prepare": "vp test list --filesOnly" },
  "imports": { "#/*": "./src/*" }
}
`,
  "vite.config.ts": `import { plover } from "@r_masseater/plover/vite";
import { defineConfig } from "vite-plus";

import { theme } from "./src/theme.ts";

export default defineConfig({
  plugins: [plover({ name: "hello-plover", theme, visibility: "owner", optOut: { login: "Cloudflare Access guards it" } })],
});
`,
  "src/routes.ts": `import { Route } from "effect/ui";

export const AppRoute = Route.union({ Home: Route.make("/"), NotFound: Route.make("/*") });
`,
  "src/messages.ts": `import { defineMessages } from "@r_masseater/plover";

export const messages = defineMessages({
  locales: ["en"],
  defaultLocale: "en",
  messages: {
    homeTitle: { en: "Hello" },
    homeDescription: { en: "The smallest plover app." },
    notFoundTitle: { en: "Not found" },
    notFoundDescription: { en: "No page lives at this address." },
  },
});
`,
  "src/theme.ts": `import { defaultTheme } from "@r_masseater/plover/theme";

export const theme = defaultTheme();
`,
  "src/home-page.ts": `import { plain } from "@r_masseater/plover";
import { Heading, Main } from "@r_masseater/plover/ui";
import { Schema } from "effect";

import { messages } from "#/messages.ts";

export const HomePage = plain("HomePage", Schema.Struct({}), (html) =>
  Main(html).children(Heading(html, { level: 1 }).children(messages.text("homeTitle"))),
);
`,
  "src/app.ts": `import { page, pages } from "@r_masseater/plover";
import { Main, NotFoundHeading } from "@r_masseater/plover/ui";

import { HomePage } from "#/home-page.ts";
import { messages } from "#/messages.ts";
import { AppRoute } from "#/routes.ts";

const { text } = messages;

export const app = pages(AppRoute, {
  pages: {
    Home: page(HomePage, {
      head: () => ({ title: text("homeTitle"), description: text("homeDescription") }),
    }),
  },
  notFound: {
    head: () => ({ title: text("notFoundTitle"), description: text("notFoundDescription") }),
    view: (html) => Main(html).children(NotFoundHeading(html)),
  },
  i18n: messages,
});
`,
  "src/icon.svg": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0f172a"/><path d="M18 33l9 9 19-20" fill="none" stroke="#f8fafc" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>
`,
};

/** @hime5 plover.skill-tasks-fixture.mistake */
export type Mistake = Readonly<{
  remove: readonly string[];
  replace: Readonly<Record<string, readonly [string, string]>>;
}>;

/** @hime5 plover.skill-tasks-fixture.without-icon */
export const WITHOUT_ICON: Mistake = { remove: ["src/icon.svg"], replace: {} };

/** @hime5 plover.skill-tasks-fixture.renamed-export */
export const RENAMED_EXPORT: Mistake = {
  remove: [],
  replace: { "src/app.ts": ["export const app =", "export const App ="] },
};

/** @hime5 plover.skill-tasks-fixture.public-page */
export const PUBLIC_PAGE: Mistake = {
  remove: [],
  replace: {
    "vite.config.ts": [
      'visibility: "owner"',
      'visibility: { origin: "https://example.com", image: "/og.png", indexed: false, routes: ["/"] }',
    ],
    "src/app.ts": ["i18n: messages", 'i18n: messages,\n  prerender: ["/"]'],
  },
};

/** @hime5 plover.skill-tasks-fixture.opts-out */
const OPTS_OUT = ', optOut: { login: "Cloudflare Access guards it" }';

/** @hime5 plover.skill-tasks-fixture.plover-call */
const PLOVER_CALL = `plover({ name: "hello-plover", theme, visibility: "owner"${OPTS_OUT} })`;

/** @hime5 plover.skill-tasks-fixture.without-values */
export const WITHOUT_VALUES: Mistake = {
  remove: [],
  replace: {
    "vite.config.ts": [PLOVER_CALL, "plover()"],
  },
};

/** @hime5 plover.skill-tasks-fixture.undecided-login */
export const UNDECIDED_LOGIN: Mistake = {
  remove: [],
  replace: { "vite.config.ts": [OPTS_OUT, ""] },
};

/** @hime5 plover.skill-tasks-fixture.without-reason */
export const WITHOUT_REASON: Mistake = {
  remove: [],
  replace: { "vite.config.ts": [OPTS_OUT, ', optOut: { login: " unused " }'] },
};

/** @hime5 plover.skill-tasks-fixture.part-of-removed-login */
export const PART_OF_REMOVED_LOGIN: Mistake = {
  remove: [],
  replace: {
    "src/home-page.ts": [
      'import { Schema } from "effect";',
      'import { Schema } from "effect";\nexport { LoginButton } from "@r_masseater/plover/login";',
    ],
  },
};
