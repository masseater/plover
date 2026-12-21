import type { Html } from "effect/ui/html";

import { styled } from "./attributed.ts";
import type { HtmlElement } from "./element.ts";

/** @stability experimental */
export const Disclosure = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "details"> =>
  styled(html.details, "disclosure");

/** @stability experimental */
export const DisclosureSummary = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "summary"> =>
  styled(html.summary, "disclosure-summary");
