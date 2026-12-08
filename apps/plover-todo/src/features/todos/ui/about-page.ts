import { plain } from "@masseater.dev/plover";
import { Schema } from "effect";

const ABOUT = "plover-todo prerendered at build time";

/** @stability experimental */
export const AboutPage = plain("AboutPage", Schema.Struct({}), (html) =>
  html.main.children(html.h1.attr("id", "about").children(ABOUT)),
);
