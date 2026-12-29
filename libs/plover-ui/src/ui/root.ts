import type {
  AppServices,
  Failing,
  NotFound,
  Page,
  PageChunk,
  PageHead,
  PageServices,
  PageTable,
  Shell,
  Tagged,
} from "@r_masseater/plover-model/app-definition";
import { Effect, Option, Record, Struct, pipe } from "effect";
import type { Route as UiRoute, Router, View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { notePrefetch } from "#/prefetch-log/index.ts";

/** @internal */
export interface RootParts<Route extends Tagged> {
  readonly shell: Option.Option<Shell<Route>>;
  readonly pages: PageTable;
  readonly notFound: NotFound;
}

/** @internal */
export type Content<Route> = <Msg>(
  html: Html.H<Msg>,
  route: Route,
  failing: Failing<Msg>,
) => View.Content<Msg, PageServices>;

/** @hime5 plover.root.nothing */
const NOTHING: readonly Router.Page<AppServices>[] = [];

const pageOf = (pages: PageTable, route: Tagged): Option.Option<Page<never>> =>
  pipe(
    Record.get(pages, Struct.get(route, "_tag")),
    Option.filter((found) => found.found(route)),
  );

/** @internal */
export const missingOf =
  (pages: PageTable) =>
  (route: Tagged): boolean =>
    Option.isNone(pageOf(pages, route));

/** @internal */
export const chunkOf =
  (pages: PageTable) =>
  (route: Tagged): Option.Option<PageChunk> =>
    pageOf(pages, route).pipe(Option.flatMap(({ chunk }) => chunk));

/** @internal */
export const everyPageOf = (pages: PageTable): Effect.Effect<void> =>
  Effect.forEach(
    Record.values(pages),
    ({ chunk }) =>
      Option.match(chunk, {
        onNone: () => Effect.void,
        onSome: ({ arrive }) => Effect.asVoid(arrive),
      }),
    { concurrency: "unbounded", discard: true },
  );

/** @internal */
export const headOf =
  <Route extends Tagged>({ pages, notFound }: Pick<RootParts<Route>, "pages" | "notFound">) =>
  (route: Route): PageHead =>
    Option.match(pageOf(pages, route), {
      onNone: notFound.head,
      onSome: (found) => found.head(route),
    });

/** @internal */
export const prefetchOf = (
  routes: Readonly<{ routes: Readonly<Record<string, unknown>> }> &
    Pick<UiRoute.AnyUnion, "printPath">,
  pages: PageTable,
): Router.PrefetchMap<Router.Routes> =>
  pipe(
    routes.routes,
    Record.map((_route, tag) => (route: Tagged): readonly Router.Page<AppServices>[] => {
      notePrefetch(routes.printPath(route));
      return Option.match(Record.get(pages, tag), {
        onNone: () => NOTHING,
        onSome: (found) => found.prefetched(route),
      });
    }),
  );

/** @internal */
export const contentOf =
  <Route extends Tagged>({ shell, pages, notFound }: RootParts<Route>): Content<Route> =>
  (html, route, failing) => {
    const page = Option.match(pageOf(pages, route), {
      onNone: () => notFound.view(html),
      onSome: (found) => found.mount(html, route, failing),
    });
    return Option.match(shell, {
      onNone: () => page,
      onSome: (around) =>
        around(html, { key: "shell", props: { route }, slots: { page }, ...failing }),
    });
  };
