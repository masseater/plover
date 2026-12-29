import { encodedPath, pagePath } from "@r_masseater/plover-model/app-definition";
import type { App, Public } from "@r_masseater/plover-model/app-definition";
import { isMultilingual } from "@r_masseater/plover-model/i18n";
import { Array as Arr, Option, String as Str, pipe } from "effect";

/** @hime5 plover.site-listing.home */
const HOME = "/";

/** @internal */
export type Paged = Pick<App, "prerender" | "i18n">;

/**
 * @hime5 plover.site-listing.titled
 * @internal
 */
export type Titled = Pick<App, "prerender" | "headOf"> & {
  readonly site: Pick<App["site"], "name">;
  readonly routes: Pick<App["routes"], "parse">;
};

const escaped = (text: string): string =>
  pipe(
    text,
    Str.replaceAll("&", "&amp;"),
    Str.replaceAll("<", "&lt;"),
    Str.replaceAll(">", "&gt;"),
  );

const pagesOf = ({ prerender = [] }: Pick<App, "prerender">): readonly string[] =>
  pipe([HOME, ...prerender], Arr.dedupe);

const alternatesOf = ({ i18n }: Paged, url: string): string => {
  if (!isMultilingual(i18n)) {
    return "";
  }
  return pipe(
    i18n.locales,
    Arr.map(
      (locale) =>
        `<xhtml:link rel="alternate" hreflang="${locale}" href="${escaped(`${url}?lang=${locale}`)}"/>`,
    ),
    Arr.join(""),
  );
};

/** @internal */
export const sitemapOf =
  (base: string) =>
  (app: Paged, { origin }: Pick<Public, "origin">): string => {
    const urls = pipe(
      pagesOf(app),
      Arr.map((path) => {
        const url = `${origin}${encodedPath(pagePath(base)(path))}`;
        return `<url><loc>${escaped(url)}</loc>${alternatesOf(app, url)}</url>`;
      }),
      Arr.join(""),
    );
    return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${urls}</urlset>`;
  };

/** @internal */
export const llmsOf =
  (base: string) =>
  (app: Titled, { origin }: Pick<Public, "origin">): string => {
    const home = pipe(
      app.routes.parse(HOME),
      Option.map((route) => `\n> ${app.headOf(route).description}\n`),
      Option.getOrElse(() => ""),
    );
    const pages = pipe(
      pagesOf(app),
      Arr.map((path) =>
        pipe(
          app.routes.parse(path),
          Option.map((route) => {
            const { title, description } = app.headOf(route);
            return `- [${title}](${origin}${encodedPath(pagePath(base)(path))}): ${description}`;
          }),
        ),
      ),
      Arr.getSomes,
      Arr.join("\n"),
    );
    return `# ${app.site.name}\n${home}\n## Pages\n\n${pages}\n`;
  };
