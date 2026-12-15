import { Array as Arr, Option, Predicate, pipe } from "effect";
import { transform } from "lightningcss";
import type { FontFaceProperty, FontFaceRule, TokenOrValue } from "lightningcss";
import type { Plugin } from "vite-plus";

import { cssReports } from "./logical-css.ts";
import type { Output } from "./logical-css.ts";

/** @hime5 plover.font-faces.metric-overrides */
const METRIC_OVERRIDES: ReadonlySet<string> = new Set([
  "size-adjust",
  "ascent-override",
  "descent-override",
]);

/** @hime5 plover.font-faces.displays */
const DISPLAYS: ReadonlySet<string> = new Set(["swap", "optional"]);

/** @hime5 plover.font-faces.font-display */
const FONT_DISPLAY = "font-display";

/** @hime5 plover.font-faces.unnamed */
const UNNAMED = "a font";

const customOf = (property: FontFaceProperty): Option.Option<string> => {
  if (property.type !== "custom") {
    return Option.none();
  }
  return Option.some(property.value.name);
};

const identsOf = (tokens: readonly TokenOrValue[]): readonly string[] =>
  pipe(
    tokens,
    Arr.flatMap((token) => {
      if (token.type === "token" && token.value.type === "ident") {
        return [token.value.value];
      }
      return [];
    }),
  );

const displayOf = (properties: readonly FontFaceProperty[]): Option.Option<string> =>
  pipe(
    properties,
    Arr.findFirst((property) => property.type === "custom" && property.value.name === FONT_DISPLAY),
    Option.flatMap((property) => {
      if (property.type !== "custom") {
        return Option.none();
      }
      return Arr.head(identsOf(property.value.value));
    }),
  );

const familyOf = (properties: readonly FontFaceProperty[]): string =>
  pipe(
    properties,
    Arr.findFirst((property) => property.type === "font-family"),
    Option.flatMap((property) => {
      if (Predicate.isString(property.value)) {
        return Option.some(`"${property.value}"`);
      }
      return Option.none();
    }),
    Option.getOrElse(() => UNNAMED),
  );

const faceProblems = (file: string, { properties }: FontFaceRule): readonly string[] => {
  const family = familyOf(properties);
  const adjusted = pipe(
    properties,
    Arr.some((property) => Option.exists(customOf(property), (name) => METRIC_OVERRIDES.has(name))),
  );
  const display = displayOf(properties);
  return [
    ...Arr.filter(
      [
        `${file} declares @font-face for ${family} without size-adjust, so text shifts when the font arrives. Add size-adjust, ascent-override and descent-override that match the fallback font.`,
      ],
      () => !adjusted,
    ),
    ...Arr.filter(
      [
        `${file} declares @font-face for ${family} without font-display: swap or optional, so text stays hidden while the font loads.`,
      ],
      () => !Option.exists(display, (shown) => DISPLAYS.has(shown)),
    ),
  ];
};

/** @internal */
export const fontFaceProblems = (file: string, code: string): readonly string[] => {
  const found: string[] = [];
  transform({
    filename: file,
    code: new TextEncoder().encode(code),
    errorRecovery: true,
    visitor: {
      Rule: {
        "font-face": (rule): void => {
          found.push(...faceProblems(file, rule.value));
        },
      },
    },
  });
  return found;
};

/** @internal */
export const fontReportsOf: (bundle: Readonly<Record<string, Output>>) => readonly string[] =
  cssReports(fontFaceProblems);

/** @internal */
export const fontFaces = (): Plugin => ({
  name: "plover:font-faces",
  enforce: "post",
  generateBundle(_options, bundle): void {
    const reports = fontReportsOf(bundle);
    if (Arr.isReadonlyArrayNonEmpty(reports)) {
      this.error(Arr.join(reports, "\n"));
    }
  },
});
