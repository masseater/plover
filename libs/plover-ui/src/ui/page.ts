import { PageTypeId } from "@r_masseater/plover-model/model/index.ts";
import type {
  AppServices,
  Page,
  PageHead,
  PageServices,
} from "@r_masseater/plover-model/model/index.ts";
import { Function as Fn, Option } from "effect";
import type { Component } from "effect/ui";
import { Router } from "effect/ui";
import type { Html } from "effect/ui/html";

/** @stability experimental */
export type PageOptions<Shown, Props> = (Partial<Props> extends Props
  ? Readonly<{ props?: (route: Shown) => Props }>
  : Readonly<{ props: (route: Shown) => Props }>) &
  Readonly<{
    head: (route: Shown) => PageHead;
    key?: (route: Shown) => string;
    found?: (route: Shown) => boolean;
    prefetch?: false;
  }>;

/** @stability experimental */
export type Served<Needed> = [Needed] extends [AppServices]
  ? unknown
  : Readonly<{
      "plover prefetches a page from the app root, so every query of the page must be a remote query of the app, or the page passes prefetch: false": Exclude<
        Needed,
        AppServices
      >;
    }>;

/** @hime5 plover.page.page-key */
const PAGE_KEY = "page";

/** @hime5 plover.page.nothing */
const NOTHING: readonly Router.Page<AppServices>[] = [];

/** @stability experimental */
export function page<
  Name extends string,
  Props,
  Model,
  Msg,
  Elements extends Html.Elements,
  Queries,
  Shown,
>(
  component: Component.Component<Name, Props, Model, Msg, never, PageServices, Elements, Queries>,
  options: PageOptions<NoInfer<Shown>, Props> & Readonly<{ prefetch: false }>,
): Page<Shown>;
/** @stability experimental */
export function page<
  Name extends string,
  Props,
  Model,
  Msg,
  Elements extends Html.Elements,
  Queries,
  Shown,
>(
  component: Component.Component<Name, Props, Model, Msg, never, PageServices, Elements, Queries> &
    Served<
      Router.PageRequirements<
        Component.Component<Name, Props, Model, Msg, never, PageServices, Elements, Queries>
      >
    >,
  options: PageOptions<NoInfer<Shown>, Props>,
): Page<Shown>;
export function page(
  component: Component.Component<
    string,
    unknown,
    unknown,
    unknown,
    never,
    PageServices,
    Html.Elements
  >,
  options: PageOptions<unknown, unknown>,
): Page<unknown> {
  const propsOf = (route: unknown): unknown =>
    Option.match(Option.fromUndefinedOr(options.props), {
      onNone: () => ({}),
      onSome: (props) => props(route),
    });
  const keyOf = (route: unknown): string =>
    Option.match(Option.fromUndefinedOr(options.key), {
      onNone: () => PAGE_KEY,
      onSome: (key) => key(route),
    });
  const found = (route: unknown): boolean =>
    Option.match(Option.fromUndefinedOr(options.found), {
      onNone: () => true,
      onSome: (has) => has(route),
    });
  const prefetched = (route: unknown): readonly Router.Page<AppServices>[] => {
    if (options.prefetch === false || !found(route)) {
      return NOTHING;
    }
    return [Router.page(component, propsOf(route))];
  };
  return {
    [PageTypeId]: Fn.constVoid,
    mount: (html, route, failing) =>
      component(html, { key: keyOf(route), props: propsOf(route), ...failing }),
    head: options.head,
    found,
    prefetched,
  };
}
