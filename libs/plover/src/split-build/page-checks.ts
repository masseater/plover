import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";
import { Window } from "happy-dom";

/** @hime5 plover.page-checks.window */
const window = new Window({ url: "http://plover.invalid" });

/** @hime5 plover.page-checks.one */
const ONE = 1;

/**
 * @hime5 plover.page-checks.checked
 * @internal
 */
export interface Checked {
  readonly page: string;
  readonly title: Option.Option<string>;
  readonly problems: readonly string[];
}

const nonEmpty = (value: string | null | undefined): Option.Option<string> =>
  pipe(Option.fromNullishOr(value), Option.filter(Str.isNonEmpty));

const problemWhen = (problem: boolean, message: string): readonly string[] =>
  Arr.filter([message], () => problem);

const elementText = (
  element: Readonly<{ textContent: string | null }> | null,
): Option.Option<string> =>
  pipe(
    Option.fromNullishOr(element),
    Option.flatMap((found) => nonEmpty(found.textContent)),
  );

const metaContent = (
  element: Readonly<{ getAttribute: (name: string) => string | null }> | null,
): Option.Option<string> =>
  pipe(
    Option.fromNullishOr(element),
    Option.flatMap((found) => nonEmpty(found.getAttribute("content"))),
  );

/** @internal */
export const checkedPage = (page: string, html: string): Checked => {
  const document = new window.DOMParser().parseFromString(html, "text/html");
  const title = elementText(document.querySelector("title"));
  const description = metaContent(document.querySelector('meta[name="description"]'));
  const headings = document.querySelectorAll("h1").length;
  const unsized = pipe(
    Arr.fromIterable(document.querySelectorAll("img")),
    Arr.filter((image) => !(image.hasAttribute("width") && image.hasAttribute("height"))),
    Arr.map((image) => image.outerHTML),
  );
  const problems = [
    ...problemWhen(Option.isNone(title), `${page} has no <title>. Give the route a title in head.`),
    ...problemWhen(
      Option.isNone(description),
      `${page} has no description. Give the route a description in head.`,
    ),
    ...problemWhen(
      headings !== ONE,
      `${page} has ${headings.toString()} <h1> elements. A page has exactly one.`,
    ),
    ...pipe(
      unsized,
      Arr.map((tag) => `${page} has ${tag} without width and height. Give every image its size.`),
    ),
  ];
  return { page, title, problems };
};

/** @hime5 plover.page-checks.titled */
interface Titled {
  readonly page: string;
  readonly text: string;
}

const titledOf = ({ page, title }: Checked): readonly Titled[] =>
  title.pipe(
    Option.map((text) => ({ page, text })),
    Option.toArray,
  );

const shared = ([text, titled]: readonly [string, readonly Titled[]]): string =>
  `${pipe(
    titled,
    Arr.map(({ page }) => page),
    Arr.join(", "),
  )} share the title "${text}". Give each page its own title.`;

/** @internal */
export const duplicateTitles = (checked: readonly Checked[]): readonly string[] =>
  pipe(
    checked,
    Arr.flatMap(titledOf),
    Arr.groupBy(({ text }) => text),
    Rec.toEntries,
    Arr.filter(([, titled]) => titled.length > ONE),
    Arr.map(shared),
  );

/** @internal */
export const pageProblems = (checked: readonly Checked[]): readonly string[] => [
  ...pipe(
    checked,
    Arr.flatMap(({ problems }) => problems),
  ),
  ...duplicateTitles(checked),
];
