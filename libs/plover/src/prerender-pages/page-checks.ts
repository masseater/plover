import { PSEUDO_LOCALE, PSEUDO_CLOSE, PSEUDO_OPEN } from "@r_masseater/plover-model/i18n";
import { attributeOf, textOf } from "@r_masseater/quinvaro";
import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

import { elementsOf, hasAttribute, outerHtmlOf, shownTextsOf } from "./html-ast.ts";
import { vitalsProblems } from "./vitals-checks.ts";

/** @hime5 plover.page-checks.only-entry */
const ONLY_ENTRY = 1;

/**
 * @hime5 plover.page-checks.checked
 * @internal
 */
export interface Checked {
  readonly page: string;
  readonly title: Option.Option<string>;
  readonly problems: readonly string[];
}

const problemWhen = (problem: boolean, message: string): readonly string[] =>
  Arr.filter([message], () => problem);

/** @hime5 plover.page-checks.main-id */
const MAIN_ID = "main";

/** @hime5 plover.page-checks.narrowest-width */
const NARROWEST_WIDTH = 320;

/** @hime5 plover.page-checks.width-properties */
const WIDTH_PROPERTIES: ReadonlySet<string> = new Set([
  "width",
  "min-width",
  "inline-size",
  "min-inline-size",
]);

/** @hime5 plover.page-checks.pixels */
const PIXELS = "px";

const pixelsOf = (value: string): Option.Option<number> =>
  pipe(
    Option.some(Str.trim(value)),
    Option.filter(Str.endsWith(PIXELS)),
    Option.map((text) => Number(Str.takeLeft(text.length - PIXELS.length)(text))),
    Option.filter(Number.isFinite),
  );

const fixedWidthOf = (style: string): Option.Option<number> =>
  pipe(
    Str.split(";")(style),
    Arr.flatMap((declaration) => {
      const [property, ...values] = Str.split(":")(declaration);
      return pipe(
        Option.some(Arr.join(values, ":")),
        Option.filter(() => WIDTH_PROPERTIES.has(Str.trim(property))),
        Option.flatMap(pixelsOf),
        Option.toArray,
      );
    }),
    Arr.head,
  );

const landmarkProblems = (
  page: string,
  elements: ReturnType<typeof elementsOf>,
): readonly string[] => {
  const mains = pipe(
    elements,
    Arr.filter((element) => element.tagName === "main"),
  );
  const named = pipe(
    mains,
    Arr.filter((element) => Option.contains(attributeOf("id")(element), MAIN_ID)),
  ).length;
  const wide = pipe(
    elements,
    Arr.filter((element) =>
      pipe(
        attributeOf("style")(element),
        Option.flatMap(fixedWidthOf),
        Option.exists((width) => width > NARROWEST_WIDTH),
      ),
    ),
    Arr.map(outerHtmlOf),
  );
  return [
    ...problemWhen(
      mains.length !== ONLY_ENTRY || named !== ONLY_ENTRY,
      `${page} has ${mains.length.toString()} <main> elements. A page has exactly one, <main id="main">, drawn with Main from @r_masseater/plover/ui.`,
    ),
    ...pipe(
      wide,
      Arr.map(
        (tag) =>
          `${page} has ${tag} fixed wider than ${NARROWEST_WIDTH.toString()}px, which breaks a 320px wide screen. Size it with the layout parts of @r_masseater/plover/ui.`,
      ),
    ),
  ];
};

/** @internal */
export const checkedPage = (page: string, html: string): Checked => {
  const elements = elementsOf(html);
  const title = pipe(
    elements,
    Arr.findFirst((element) => element.tagName === "title"),
    Option.map(textOf),
    Option.filter(Str.isNonEmpty),
  );
  const description = pipe(
    elements,
    Arr.findFirst(
      (element) =>
        element.tagName === "meta" && Option.contains(attributeOf("name")(element), "description"),
    ),
    Option.flatMap((element) => attributeOf("content")(element)),
    Option.filter(Str.isNonEmpty),
  );
  const headings = pipe(
    elements,
    Arr.filter((element) => element.tagName === "h1"),
  ).length;
  const unsized = pipe(
    elements,
    Arr.filter(
      (element) =>
        element.tagName === "img" &&
        !(hasAttribute(element, "width") && hasAttribute(element, "height")),
    ),
    Arr.map(outerHtmlOf),
  );
  const problems = [
    ...problemWhen(Option.isNone(title), `${page} has no <title>. Give the route a title in head.`),
    ...problemWhen(
      Option.isNone(description),
      `${page} has no description. Give the route a description in head.`,
    ),
    ...problemWhen(
      headings !== ONLY_ENTRY,
      `${page} has ${headings.toString()} <h1> elements. A page has exactly one.`,
    ),
    ...pipe(
      unsized,
      Arr.map((tag) => `${page} has ${tag} without width and height. Give every image its size.`),
    ),
    ...landmarkProblems(page, elements),
    ...vitalsProblems(page, elements),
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
    Arr.filter(([, titled]) => titled.length > ONLY_ENTRY),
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

/**
 * @hime5 plover.page-checks.pseudo-query
 * @internal
 */
export const PSEUDO_QUERY = `?lang=${PSEUDO_LOCALE}`;

/** @hime5 plover.page-checks.letter */
const LETTER = /\p{L}/u;

const innermostOf = (text: string): Option.Option<readonly [number, number]> =>
  pipe(
    Str.indexOf(PSEUDO_CLOSE)(text),
    Option.flatMap((close) =>
      pipe(
        Str.takeLeft(close)(text),
        Str.lastIndexOf(PSEUDO_OPEN),
        Option.map((open) => [open, close + PSEUDO_CLOSE.length] as const),
      ),
    ),
  );

const outsideMarks = (text: string): string =>
  Option.match(innermostOf(text), {
    onNone: () => text,
    onSome: ([open, end]) => outsideMarks(`${Str.takeLeft(open)(text)}${Str.slice(end)(text)}`),
  });

/** @internal */
export const untranslatedIn = (page: string, html: string): readonly string[] =>
  pipe(
    shownTextsOf(html),
    Arr.filter((text) => LETTER.test(outsideMarks(text))),
    Arr.map(Str.trim),
    Arr.dedupe,
    Arr.map(
      (text) =>
        `${page} shows "${text}" untranslated in the x-pseudo locale. Show it through the app's defineMessages catalog, a format function or verbatim, or mark user content with translate="no".`,
    ),
  );
