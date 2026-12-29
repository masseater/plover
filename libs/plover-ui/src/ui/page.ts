import { PageTypeId } from "@r_masseater/plover-model/app-definition";
import type {
  AppServices,
  Page,
  PageChunk,
  PageHead,
  PageServices,
} from "@r_masseater/plover-model/app-definition";
import { Effect, Function as Fn, Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import type { Component } from "effect/ui";
import { Router, View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { DeferredTypeId, isDeferred } from "#/late-parts/index.ts";
import type { DeferredPage, EagerPage } from "#/late-parts/index.ts";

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

/** @hime5 plover.page.no-content */
const NO_CONTENT = View.text("");

/** @hime5 plover.page.nothing */
const NOTHING: readonly Router.Page<AppServices>[] = [];

/** @hime5 plover.page.parts */
interface PageParts {
  readonly component: EagerPage | DeferredPage["component"];
  readonly chunk: Option.Option<PageChunk>;
}

const partsOf = (given: EagerPage | DeferredPage): PageParts => {
  if (isDeferred(given)) {
    return { component: given.component, chunk: Option.some(given[DeferredTypeId]) };
  }
  return { component: given, chunk: Option.none() };
};

const requested = (chunk: Option.Option<PageChunk>): void => {
  for (const { arrive } of Option.toArray(chunk)) {
    Effect.runFork(arrive);
  }
};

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
  given: EagerPage | DeferredPage,
  options: PageOptions<unknown, unknown>,
): Page<unknown> {
  const { component, chunk } = partsOf(given);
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
    if (!found(route)) {
      return NOTHING;
    }
    if (options.prefetch === false) {
      requested(chunk);
      return NOTHING;
    }
    return [Router.page(component, propsOf(route))];
  };
  return {
    [PageTypeId]: Fn.constVoid,
    mount: (html, route, { onFailure, fallback }) =>
      component(html, {
        key: keyOf(route),
        props: propsOf(route),
        onFailure,
        fallback: (result) => {
          if (AsyncResult.isFailure(result)) {
            return fallback(result);
          }
          return NO_CONTENT;
        },
      }),
    head: options.head,
    found,
    prefetched,
    chunk,
  };
}
