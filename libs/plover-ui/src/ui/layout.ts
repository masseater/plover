import type { Shell } from "@r_masseater/plover-model/model/index.ts";
import { Option, Schema, pipe } from "effect";
import type { View } from "effect/ui";
import { Html } from "effect/ui/html";
import type { HtmlHead } from "effect/ui/html";

/** @stability experimental */
export interface LayoutParts<Route> {
  readonly name: string;
  readonly head?: (route: Route) => readonly HtmlHead.Entry[];
  readonly view: (html: Html.H<never>, page: View.Outlet, route: Route) => View.Content<never>;
}

/** @hime5 plover.layout.no-head */
const NO_HEAD: readonly HtmlHead.Entry[] = [];

/** @stability experimental */
export const layout = <Route>(
  routes: Schema.Codec<Route, unknown>,
  { name, head, view }: LayoutParts<Route>,
): Shell<Route> => {
  const headOf = (route: Route): readonly HtmlHead.Entry[] =>
    pipe(
      Option.fromUndefinedOr(head),
      Option.match({ onNone: () => NO_HEAD, onSome: (entries) => entries(route) }),
    );
  return Html.component({
    name,
    props: Schema.Struct({ route: routes }),
    model: Schema.Struct({}),
    message: Schema.Never,
    slots: ["page"],
  }).make({
    init: () => ({}),
    update: (step) => step.model,
    head: ({ props }) => headOf(props.route),
    view: (html) => view(html, html.slots.page, html.props.route),
  });
};
