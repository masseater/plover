import { plain } from "@masseater.dev/plover";
import { Schema } from "effect";

import { messages } from "#/messages.ts";

/** @stability experimental */
export const AboutPage = plain("AboutPage", Schema.Struct({}), (html) =>
  html.main.children(html.h1.attr("id", "about").children(messages.text("aboutHeading"))),
);
