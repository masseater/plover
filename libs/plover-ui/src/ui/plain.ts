import { Schema } from "effect";
import type { Component, View } from "effect/ui";
import { Html } from "effect/ui/html";

/** @hime5 plover.plain.stateless */
const Stateless = Schema.Struct({});

/** @stability experimental */
export type NoModel = typeof Stateless.Type;

/** @stability experimental */
export const plain = <const Name extends string, Props, Needs>(
  name: Name,
  props: Schema.Codec<Props, unknown>,
  view: (html: Html.H<never>, current: Props) => View.Content<never, Needs>,
): Component.Component<Name, Props, NoModel, never, never, Needs, Html.Elements> =>
  Html.component({
    name,
    props,
    model: Stateless,
    message: Schema.Never,
  }).make({
    init: () => ({}),
    update: (step) => step.model,
    view: (html) => view(html, html.props),
  });
