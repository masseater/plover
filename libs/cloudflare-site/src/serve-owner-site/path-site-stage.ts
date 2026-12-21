import { verbatim } from "@r_masseater/plover";
import { Cluster, Link, List, Morph, Page, Stage, WavyLink } from "@r_masseater/plover/ui";
import type { HtmlElement } from "@r_masseater/plover/ui";
import { Array as Arr, Record as Rec, String as Str, pipe } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { portfolio, sectionUrl } from "#/describe-portfolio/index.ts";

const SocialLinks = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "ul"> =>
  List(html.ul, { inline: true }).children(
    pipe(
      portfolio.links,
      Arr.map(({ label, href }) =>
        html.li
          .key(href)
          .children(
            Morph(
              Link(html, { href, quiet: true }).attr("translate", "no"),
              `social-${Str.toLowerCase(label)}`,
            ).children(verbatim(label)),
          ),
      ),
    ),
  );

const SectionLinks = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "nav"> => {
  const items = pipe(
    Rec.toEntries(portfolio.sections),
    Arr.map(([category, title]) => {
      const link = Link(html, { href: sectionUrl(category), quiet: true }).attr("translate", "no");
      const label = Morph(link, `category-${category}`).children(verbatim(title));
      return html.li.key(category).children(label);
    }),
  );
  return html.nav
    .attr("aria-label", verbatim(portfolio.name))
    .children(List(html.ul, { inline: true }).children(items));
};

const PortfolioHeader = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "header"> =>
  Page(html.header, { width: "xl", gap: "md" }).children(
    Cluster(html.div, { justify: "between", gap: "md" }).children(
      WavyLink(html, { text: portfolio.name, href: `${portfolio.url}/` }),
      SocialLinks(html),
    ),
    Cluster(html.div, { justify: "center" }).children(SectionLinks(html)),
  );

/** @stability experimental */
export const PathSiteStage = <Msg>(
  html: Html.H<Msg>,
  children: View.Children<Msg, never>,
): HtmlElement<Msg, "div"> => Stage(html, { children: [PortfolioHeader(html), ...children] });
