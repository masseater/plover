import { Option, Schema } from "effect";
import { Html } from "effect/ui/html";

const BROKEN = new Error("the Broken page fails on purpose");

/** @stability experimental */
export const BrokenPage = Html.component({
  name: "BrokenPage",
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: (step) => step.model,
  view: (html) => {
    const main = html.main.children();
    return Option.getOrThrowWith(Option.none<typeof main>(), () => BROKEN);
  },
});
