import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

const TITLE = /<title[^>]*>(?<text>[^<]*)<\/title>/u;
const DESCRIPTION = /<meta name="description" content="(?<text>[^"]*)"/u;
const H1 = /<h1[\s>]/gu;
const ONE = 1;
const IMAGE = /<img\b[^>]*>/gu;
const WIDTH = /\swidth=/u;
const HEIGHT = /\sheight=/u;

/** @internal */
export interface Checked {
  readonly page: string;
  readonly title: Option.Option<string>;
  readonly problems: readonly string[];
}

const textOf = (pattern: RegExp, html: string): Option.Option<string> =>
  pipe(
    Option.fromNullishOr(pattern.exec(html)),
    Option.flatMapNullishOr((found) => found.groups),
    Option.flatMapNullishOr((groups) => groups["text"]),
    Option.filter(Str.isNonEmpty),
  );

const unsized = (html: string): readonly string[] =>
  pipe(
    Arr.fromIterable(Str.matchAll(IMAGE)(html)),
    Arr.map(([tag]) => tag),
    Arr.filter((tag) => !(WIDTH.test(tag) && HEIGHT.test(tag))),
  );

const problemWhen = (problem: boolean, message: string): readonly string[] =>
  Arr.filter([message], () => problem);

/** @internal */
export const checkedPage = (page: string, html: string): Checked => {
  const title = textOf(TITLE, html);
  const headings = Arr.length(Arr.fromIterable(Str.matchAll(H1)(html)));
  const problems = [
    ...problemWhen(Option.isNone(title), `${page} has no <title>. Give the route a title in head.`),
    ...problemWhen(
      Option.isNone(textOf(DESCRIPTION, html)),
      `${page} has no description. Give the route a description in head.`,
    ),
    ...problemWhen(
      headings !== ONE,
      `${page} has ${headings.toString()} <h1> elements. A page has exactly one.`,
    ),
    ...pipe(
      unsized(html),
      Arr.map((tag) => `${page} has ${tag} without width and height. Give every image its size.`),
    ),
  ];
  return { page, title, problems };
};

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
