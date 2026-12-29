import type { App, Tagged } from "@r_masseater/plover-model/app-definition";
import { Option, Record as Rec, String as Str, pipe } from "effect";
import { HtmlServer } from "effect/ui/html";

import { pageTags, template } from "#/implementations/index.ts";

import { withThemeColor } from "./theme-color.ts";

/** @hime5 plover.page-document.head-end */
const HEAD_END = "</head>";

/**
 * @hime5 plover.page-document.shell-model
 * @internal
 */
export type ShellModel = Readonly<{ failed: boolean; route: Tagged }>;

/** @internal */
export const withPageTags = (html: string, tags: Option.Option<string>): string =>
  Option.match(tags, {
    onNone: () => html,
    onSome: (found) => pipe(html, Str.replace(HEAD_END, `${found}${HEAD_END}`)),
  });

/** @internal */
export const documentOf = ({
  theme,
  chunkOf,
}: Pick<App, "theme" | "chunkOf">): ((rendered: HtmlServer.Rendered<ShellModel>) => string) => {
  const colored = withThemeColor(theme, template);
  return (rendered) => {
    const tags = pipe(
      Option.fromUndefinedOr(rendered.model),
      Option.flatMap(({ route }) => chunkOf(route)),
      Option.flatMap(({ name }) => Rec.get(pageTags, name)),
    );
    return HtmlServer.document(withPageTags(colored, tags), rendered);
  };
};
