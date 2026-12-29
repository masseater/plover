// @vitest-environment happy-dom
import { Array as Arr, Effect, Function, Record as Rec, Schema, pipe } from "effect";
import { BrowserHost, Html } from "effect/ui/html";
import { icons } from "lucide";
import type { IconNode } from "lucide";
import { expect, test } from "vite-plus/test";

import { Icon } from "./icon.ts";

const tagsIn = (nodes: IconNode): readonly string[] =>
  pipe(
    nodes,
    Arr.map(([tag]) => tag),
  );

/** @hime5 plover.icon.test.shapes */
const SHAPES: IconNode = pipe(
  Rec.values(icons),
  Arr.flatMap(Function.identity),
  Arr.dedupeWith(([one], [other]) => one === other),
);

/** @hime5 plover.icon.test.drawn */
const Drawn = Html.component({
  name: "Drawn",
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: {},
  view: (html) => html.div.children(Icon(html, { node: SHAPES })),
});

test("an icon is drawn with every shape that lucide uses", () =>
  Effect.gen(function* draws() {
    yield* BrowserHost.mountEffect(Drawn, {}, document.body);
    const drawn = pipe(
      [...document.querySelectorAll("svg > *")],
      Arr.map(({ localName }) => localName),
    );

    expect(drawn).toStrictEqual(tagsIn(SHAPES));

    expect(drawn).toContain("ellipse");
  }).pipe(Effect.scoped, Effect.runPromise));
