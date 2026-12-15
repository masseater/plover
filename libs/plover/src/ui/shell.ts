import { Array as Arr, Option, Schema, Stream, String as Str, pipe } from "effect";
import { Head, Router, Subscription, UiSchema, Component } from "effect/ui";
import type { View } from "effect/ui";
import { Html, HtmlHead } from "effect/ui/html";
import { Toaster } from "effect/ui/kit";

import { AppFrame, FailedPage } from "#/design-system/index.ts";
import { isMultilingual, currentLocale, directionOf } from "#/i18n/index.ts";
import type { Localization, ShownLocale } from "#/i18n/index.ts";
import type {
  AppServices,
  Held,
  ShellMsg,
  PageHead,
  RoutesOf,
  Site,
  TransitionTypes,
  Visibility,
} from "#/model/index.ts";
import { traceIdOf } from "#/server-failures/index.ts";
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
  readonly visibility: Visibility;
  readonly transitionTypes: TransitionTypes<Route> | undefined;
}

/** @internal */
export type Shell<Route> = Component.Component<
  "Plover",
  { readonly route: Held<Route> },
  { readonly route: Held<Route>; readonly failed: boolean; readonly online: boolean },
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

/** @hime5 plover.shell.connection */
const CONNECTION = "plover/connection";

const connectionChanges = (): Stream.Stream<boolean> =>
  Stream.mergeAll(
    [
      Stream.fromEventListener(globalThis, "online").pipe(Stream.as(true)),
      Stream.fromEventListener(globalThis, "offline").pipe(Stream.as(false)),
    ],
    { concurrency: "unbounded" },
  ).pipe(Stream.prepend([globalThis.navigator.onLine]));

const connection = <Msg>(toMessage: (online: boolean) => Msg): Subscription.Subscription<Msg> =>
  Subscription.make(CONNECTION, Stream.suspend(connectionChanges).pipe(Stream.map(toMessage)));

const shellHead = <Route extends Readonly<{ _tag: string }>>(
  {
    site,
    theme,
    i18n,
    visibility,
    routes,
    headOf,
  }: Pick<ShellParts<Route>, "site" | "theme" | "i18n" | "visibility" | "routes" | "headOf">,
  route: Route,
): readonly View.HeadEntry<Html.Elements>[] => [
  ...siteEntries({ site, theme, i18n, base: routes.base() }),
  ...visibilityEntries(visibility, i18n, routes.printPath(route)),
  ...pageEntries(site, headOf(route)),
];

const frameOf = <Msg>(
  html: Html.H<Msg>,
  { i18n, online }: Readonly<{ i18n: Localization; online: boolean }>,
  shown: () => View.Content<Msg, AppServices>,
): View.Content<Msg, AppServices | Toaster> =>
  AppFrame(html, { direction: directionOf(shownLocale(i18n)), online, content: shown() });

/** @internal */
export const shellOf = <Route extends Readonly<{ _tag: string }>>({
  content,
  prefetch,
  routes,
  site,
  theme,
  i18n,
  headOf,
  visibility,
  transitionTypes = NO_TRANSITION_TYPES,
}: ShellParts<Route>): Shell<Route> => {
  const ShellMessage = UiSchema.TaggedEnum({
    ChangedRoute: { route: routes },
    ChangedConnection: { online: Schema.Boolean },
    Failed: {},
  });
  return Html.component({
    name: "Plover",
    props: Schema.Struct({ route: routes }),
    model: Schema.Struct({ route: routes, failed: Schema.Boolean, online: Schema.Boolean }),
    message: ShellMessage,
  })
    .make({
      init: ({ props }) => ({ route: props.route, failed: false, online: true }),
      update: {
        ChangedRoute: (step, { route }) =>
          step
            .set({ ...step.model, route, failed: false })
            .viewTransition(transitionTypes(step.model.route, route)),
        ChangedConnection: (step, { online }) => step.evolve({ online }),
        Failed: (step) => step.set({ ...step.model, failed: true }),
      },
      subscriptions: ({ model }) => [
        Router.subscription(routes, model.route, (route) => ShellMessage.ChangedRoute({ route })),
        Router.prefetch<Router.Routes, typeof prefetch>(routes, prefetch),
        connection((online) => ShellMessage.ChangedConnection({ online })),
      ],
      head: ({ model }) =>
        shellHead({ site, theme, i18n, visibility, routes, headOf }, model.route),
      view: (html, model) =>
        frameOf(html, { i18n, online: model.online }, () =>
          content(html, model.route, {
            onFailure: () => ShellMessage.Failed(),
            fallback: ({ cause }) => FailedPage(html, { traceId: traceIdOf(cause) }),
          }),
        ),
    })
    .pipe(Component.provide(Toaster.layer));
};
