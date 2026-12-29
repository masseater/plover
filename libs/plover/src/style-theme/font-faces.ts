import { KNOWN_SUFFIX } from "@r_masseater/plover-theme/theme-fonts";
import { Array as Arr, Option, Predicate, Record as Rec, String as Str, pipe } from "effect";
import { FontaineTransform } from "fontaine";
import { transform } from "lightningcss";
import type { FontFaceProperty, FontFaceRule, TokenOrValue } from "lightningcss";
import type { Plugin } from "vite-plus";

import { checkReport } from "#/build-error/index.ts";
import type { Check } from "#/build-error/index.ts";
import type { TextFile } from "#/build-files/index.ts";

import { cssOf } from "./logical-css.ts";
import type { Output } from "./logical-css.ts";

/** @hime5 plover.font-faces.check */
const FONT_CHECK: Check = {
  invariantId: "plover/font-faces",
  contract:
    "Every web font swaps in and has a fallback face on a local font whose metric overrides keep the layout from shifting.",
  fix: 'defineTheme({ fonts: { body: "m-plus-rounded-1c" } }) adds the font with its size-adjusted fallback face',
};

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
        return Option.some(property.value);
      }
      return Option.none();
    }),
    Option.getOrElse(() => UNNAMED),
  );

/**
 * @hime5 plover.font-faces.face
 * @internal
 */
export interface Face {
  readonly file: string;
  readonly family: string;
  readonly web: boolean;
  readonly adjusted: boolean;
  readonly display: Option.Option<string>;
}

/** @hime5 plover.font-faces.fallback-suffix */
const FALLBACK_SUFFIX = " Fallback";

const faceOf = (file: string, { properties }: FontFaceRule): Face => ({
  file,
  family: familyOf(properties),
  web: pipe(
    properties,
    Arr.some(
      (property) =>
        property.type === "source" &&
        pipe(
          property.value,
          Arr.some((source) => source.type === "url"),
        ),
    ),
  ),
  adjusted: pipe(
    properties,
    Arr.some((property) => Option.exists(customOf(property), (name) => METRIC_OVERRIDES.has(name))),
  ),
  display: displayOf(properties),
});

/** @internal */
export const facesIn = (file: string, code: string): readonly Face[] => {
  const found: Face[] = [];
  transform({
    filename: file,
    code: new TextEncoder().encode(code),
    errorRecovery: true,
    visitor: {
      Rule: {
        "font-face": (rule): void => {
          found.push(faceOf(file, rule.value));
        },
      },
    },
  });
  return found;
};

const fallbackOf = ({ family }: Face): string =>
  `${Str.replace(KNOWN_SUFFIX, "")(family)}${FALLBACK_SUFFIX}`;

const fallbackFor =
  (faces: readonly Face[]) =>
  (face: Face): boolean =>
    pipe(
      faces,
      Arr.some((other) => !other.web && other.adjusted && other.family === fallbackOf(face)),
    );

const swapping = (face: Face): boolean =>
  Option.exists(face.display, (shown) => DISPLAYS.has(shown));

/** @internal */
export const fontFaceProblems = (faces: readonly Face[]): readonly string[] => {
  const web = pipe(
    faces,
    Arr.filter((face) => face.web),
  );
  const unmatched = pipe(
    web,
    Arr.filter((face) => !fallbackFor(faces)(face)),
    Arr.dedupeWith((one, other) => one.family === other.family),
    Arr.map(
      (face) =>
        `${face.file} declares @font-face for "${face.family}" without an @font-face "${fallbackOf(face)}" that takes a local font and sets size-adjust, ascent-override and descent-override, so text shifts when the font arrives.`,
    ),
  );
  const hidden = pipe(
    web,
    Arr.filter((face) => !swapping(face)),
    Arr.map(
      (face) =>
        `${face.file} declares @font-face for "${face.family}" without font-display: swap or optional, so text stays hidden while the font loads.`,
    ),
  );
  return [...unmatched, ...hidden];
};

const facesOfOutput = (output: Output): readonly Face[] =>
  pipe(
    cssOf(output),
    Option.map((code) => facesIn(output.fileName, code)),
    Option.getOrElse((): readonly Face[] => []),
  );

/** @internal */
export const fontReportsOf = (bundle: Readonly<Record<string, Output>>): readonly string[] =>
  fontFaceProblems(pipe(Rec.values(bundle), Arr.flatMap(facesOfOutput)));

/** @internal */
export const fontReport = (styles: readonly TextFile[]): Option.Option<string> =>
  pipe(
    styles,
    Arr.flatMap(({ file, text }) => facesIn(file, text)),
    fontFaceProblems,
    Option.liftPredicate(Arr.isReadonlyArrayNonEmpty),
    Option.map(checkReport(FONT_CHECK, "dist/client")),
  );

/** @internal */
export const fontFaces = (): Plugin => ({
  name: "plover:font-faces",
  enforce: "post",
  generateBundle(_options, bundle): void {
    const reports = fontReportsOf(bundle);
    if (Arr.isReadonlyArrayNonEmpty(reports)) {
      this.error(checkReport(FONT_CHECK, "dist/client")(reports));
    }
  },
});

/** @internal */
export const fallbackFaces = (): readonly Plugin[] =>
  Arr.ensure(
    FontaineTransform.vite({
      fallbacks: {},
      fallbackName: (family) => `${family}${FALLBACK_SUFFIX}`,
    }),
  );
