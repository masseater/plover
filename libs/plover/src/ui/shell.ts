import { Array as Arr, Option, Schema, String as Str, pipe } from "effect";
import { Head, Router, UiSchema, Component } from "effect/ui";
import type { View } from "effect/ui";
import { Html, HtmlHead } from "effect/ui/html";
import { Toaster } from "effect/ui/kit";

import { AppFrame } from "#/design-system/index.ts";
import { isMultilingual, currentLocale, directionOf } from "#/i18n/index.ts";
import type { Localization, ShownLocale } from "#/i18n/index.ts";
import type {
  AppServices,
  Held,
  ShellMsg,
  ErrorView,
  PageHead,
  RoutesOf,
  Site,
  TransitionTypes,
  Visibility,
} from "#/model/index.ts";
import { backgroundOf } from "#/theme/index.ts";
import type { Theme } from "#/theme/index.ts";

import type { Content } from "./root.ts";

/** @internal */
export interface ShellParts<Route extends Readonly<{ _tag: string }>> {
  readonly content: Content<Route>;
  readonly prefetch: Router.PrefetchMap<Router.Routes>;
  readonly routes: RoutesOf<Route>;
  readonly site: Site;
  readonly theme: Theme;
  readonly i18n: Localization;
  readonly headOf: (route: Route) => PageHead;
  readonly error: ErrorView;
  readonly visibility: Visibility;
  readonly transitionTypes: TransitionTypes<Route> | undefined;
}

/** @internal */
export type Shell<Route> = Component.Component<
  "Plover",
  { readonly route: Held<Route> },
  { readonly route: Held<Route>; readonly failed: boolean },
  ShellMsg<Route>,
  never,
  AppServices,
  Html.Elements
>;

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

const shownLocale = (i18n: Localization): ShownLocale =>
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
  HtmlHead.lang(shownLocale(i18n)),
  HtmlHead.dir(directionOf(shownLocale(i18n))),
  HtmlHead.meta({ name: "theme-color", content: backgroundOf(theme) }),
  HtmlHead.meta({ name: "color-scheme", content: theme.colorScheme }),
  HtmlHead.meta({ property: "og:site_name", content: site.name }),
  HtmlHead.meta({ property: "og:type", content: "website" }),
  ...iconEntries(base),
];

/** @hime5 plover.shell.noindex */
const NOINDEX = HtmlHead.meta({ name: "robots", content: "noindex, nofollow" });

/** @hime5 plover.shell.x-default */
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

const visibilityEntries = (
  visibility: Visibility,
  i18n: Localization,
  path: string,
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
    HtmlHead.meta({ property: "og:image", content: `${visibility.origin}${visibility.image}` }),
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

const NO_TRANSITION_TYPES = (): readonly string[] => [];

/** @internal */
export const shellOf = <Route extends Readonly<{ _tag: string }>>({
  content,
  prefetch,
  routes,
  site,
  theme,
  i18n,
  headOf,
  error,
  visibility,
  transitionTypes = NO_TRANSITION_TYPES,
}: ShellParts<Route>): Shell<Route> => {
  const ShellMessage = UiSchema.TaggedEnum({ ChangedRoute: { route: routes }, Failed: {} });
  return Html.component({
    name: "Plover",
    props: Schema.Struct({ route: routes }),
    model: Schema.Struct({ route: routes, failed: Schema.Boolean }),
    message: ShellMessage,
  })
    .make({
      init: ({ props }) => ({ route: props.route, failed: false }),
      update: {
        ChangedRoute: (step, { route }) =>
          step
            .set({ route, failed: false })
            .viewTransition(transitionTypes(step.model.route, route)),
        Failed: (step) => step.set({ route: step.model.route, failed: true }),
      },
      subscriptions: ({ model }) => [
        Router.subscription(routes, model.route, (route) => ShellMessage.ChangedRoute({ route })),
        Router.prefetch<Router.Routes, typeof prefetch>(routes, prefetch),
      ],
      head: ({ model }) => [
        ...siteEntries({ site, theme, i18n, base: routes.base() }),
        ...visibilityEntries(visibility, i18n, routes.printPath(model.route)),
        ...pageEntries(site, headOf(model.route)),
      ],
      view: (html, model) =>
        AppFrame(html, {
          direction: directionOf(shownLocale(i18n)),
          content: content(html, model.route, {
            onFailure: () => ShellMessage.Failed(),
            fallback: () => error(html),
          }),
        }),
    })
    .pipe(Component.provide(Toaster.layer));
};
