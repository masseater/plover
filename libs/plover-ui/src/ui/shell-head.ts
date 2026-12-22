import {
  currentLocale,
  directionOf,
  documentLangOf,
  isMultilingual,
} from "@r_masseater/plover-model/i18n/index.ts";
import type { Localization, ShownLocale } from "@r_masseater/plover-model/i18n/index.ts";
import type {
  PageHead,
  RoutesOf,
  Site,
  Visibility,
} from "@r_masseater/plover-model/model/index.ts";
import { backgroundOf } from "@r_masseater/plover-theme/index.ts";
import type { Theme } from "@r_masseater/plover-theme/index.ts";
import { Array as Arr, Option, String as Str, pipe } from "effect";
import { Head } from "effect/ui";
import type { View } from "effect/ui";
import { HtmlHead } from "effect/ui/html";
import type { Html } from "effect/ui/html";

import { ogImageOf } from "#/og-image.ts";

/**
 * @internal
 */
export interface HeadParts<Route extends Readonly<{ _tag: string }>> {
  readonly routes: RoutesOf<Route>;
  readonly site: Site;
  readonly theme: Theme;
  readonly i18n: Localization;
  readonly headOf: (route: Route) => PageHead;
  readonly visibility: Visibility;
}

/** @internal */
export const titleOf = (site: Site, page: PageHead): string => {
  if (page.title === site.name) {
    return site.name;
  }
  return `${page.title} | ${site.name}`;
};

const fileIn =
  (base: string) =>
  (file: string): string => {
    if (Str.endsWith("/")(base)) {
      return `${Str.takeLeft(base.length - "/".length)(base)}/${file}`;
    }
    return `${base}/${file}`;
  };

const iconEntries = (base: string): readonly HtmlHead.Entry[] => {
  const file = fileIn(base);
  return [
    HtmlHead.link({ rel: "icon", href: file("favicon.ico"), sizes: "32x32" }),
    HtmlHead.link({ rel: "icon", href: file("icon.svg"), type: "image/svg+xml" }),
    HtmlHead.link({ rel: "apple-touch-icon", href: file("apple-touch-icon.png") }),
    HtmlHead.link({ rel: "manifest", href: file("manifest.webmanifest") }),
  ];
};

/** @internal */
export const shownLocale = (i18n: Localization): ShownLocale =>
  Option.getOrElse(currentLocale(), (): ShownLocale => i18n.defaultLocale);

const siteEntries = ({
  site,
  theme,
  i18n,
  base,
}: Readonly<{
  site: Site;
  theme: Theme;
  i18n: Localization;
  base: string;
}>): readonly HtmlHead.Entry[] => [
  HtmlHead.lang(documentLangOf(shownLocale(i18n), i18n.defaultLocale)),
  HtmlHead.dir(directionOf(shownLocale(i18n))),
  HtmlHead.meta({ name: "theme-color", content: backgroundOf(theme) }),
  HtmlHead.meta({ name: "color-scheme", content: theme.colorScheme }),
  HtmlHead.meta({ property: "og:site_name", content: site.name }),
  HtmlHead.meta({ property: "og:type", content: "website" }),
  ...iconEntries(base),
];

/** @hime5 plover.shell-head.noindex */
const NOINDEX = HtmlHead.meta({ name: "robots", content: "noindex, nofollow" });

/** @hime5 plover.shell-head.x-default */
const X_DEFAULT = "x-default";

const alternateEntries = (i18n: Localization, url: string): readonly HtmlHead.Entry[] => {
  if (!isMultilingual(i18n)) {
    return [];
  }
  return [
    ...pipe(
      i18n.locales,
      Arr.map((locale) =>
        HtmlHead.link({ rel: "alternate", hreflang: locale, href: `${url}?lang=${locale}` }),
      ),
    ),
    HtmlHead.link({ rel: "alternate", hreflang: X_DEFAULT, href: url }),
  ];
};

/** @hime5 plover.shell-head.place */
interface Place {
  readonly path: string;
  readonly image: string;
}

const visibilityEntries = (
  visibility: Visibility,
  i18n: Localization,
  { path, image }: Place,
): readonly HtmlHead.Entry[] => {
  if (visibility === "private") {
    return [NOINDEX];
  }
  const url = `${visibility.origin}${path}`;
  return [
    ...Arr.filter([NOINDEX], () => !visibility.indexed),
    ...alternateEntries(i18n, url),
    HtmlHead.link({ rel: "canonical", href: url }),
    HtmlHead.meta({ property: "og:url", content: url }),
    HtmlHead.meta({ property: "og:image", content: `${visibility.origin}${image}` }),
    HtmlHead.meta({ name: "twitter:card", content: "summary_large_image" }),
  ];
};

const pageEntries = (site: Site, page: PageHead): readonly View.HeadEntry<Html.Elements>[] => {
  const title = titleOf(site, page);
  return [
    Head.title(title),
    HtmlHead.meta({ name: "description", content: page.description }),
    HtmlHead.meta({ property: "og:title", content: title }),
    HtmlHead.meta({ property: "og:description", content: page.description }),
  ];
};

const structuredData = (
  site: Site,
  visibility: Visibility,
  { page, path, image }: Place & Readonly<{ page: PageHead }>,
): readonly HtmlHead.Entry[] => {
  if (visibility === "private") {
    return [];
  }
  const webPage = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: titleOf(site, page),
    description: page.description,
    url: `${visibility.origin}${path}`,
    image: `${visibility.origin}${image}`,
  };
  return [HtmlHead.jsonLd({ ...webPage, ...page.jsonLd })];
};

/** @internal */
export const shellHead = <Route extends Readonly<{ _tag: string }>>(
  { site, theme, i18n, visibility, routes, headOf }: HeadParts<Route>,
  route: Route,
): readonly View.HeadEntry<Html.Elements>[] => {
  const path = routes.printPath(route);
  const place = { path, image: ogImageOf(routes.base(), path) };
  return [
    ...siteEntries({ site, theme, i18n, base: routes.base() }),
    ...visibilityEntries(visibility, i18n, place),
    ...pageEntries(site, headOf(route)),
    ...structuredData(site, visibility, { ...place, page: headOf(route) }),
  ];
};
