import { Main } from "@masseater.dev/plover/ui";
import { Option, Schema } from "effect";
import { Html } from "effect/ui/html";

/** @hime5 plover-todo.broken-page.broken */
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
    const main = Main(html).children();
    return Option.getOrThrowWith(Option.none<typeof main>(), () => BROKEN);
  },
});
