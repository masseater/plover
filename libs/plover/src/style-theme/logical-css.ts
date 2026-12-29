import { Array as Arr, Option, Predicate, Record as Rec, String as Str, pipe } from "effect";
import { transform } from "lightningcss";
import type { Declaration } from "lightningcss";
import type { Plugin } from "vite-plus";

import { checkReport } from "#/build-error/index.ts";
import type { Check } from "#/build-error/index.ts";

/** @hime5 plover.logical-css.check */
const LOGICAL_CHECK: Check = {
  invariantId: "plover/logical-css",
  contract: "Stylesheets use logical properties so pages lay out in every writing direction.",
  fix: "Write margin-inline-start instead of margin-left, inset-inline-end instead of right, and so on.",
};

/** @hime5 plover.logical-css.logical */
const LOGICAL: Readonly<Record<string, string>> = {
  "margin-left": "margin-inline-start",
  "margin-right": "margin-inline-end",
  "padding-left": "padding-inline-start",
  "padding-right": "padding-inline-end",
  "scroll-margin-left": "scroll-margin-inline-start",
  "scroll-margin-right": "scroll-margin-inline-end",
  "scroll-padding-left": "scroll-padding-inline-start",
  "scroll-padding-right": "scroll-padding-inline-end",
  left: "inset-inline-start",
  right: "inset-inline-end",
  "border-left": "border-inline-start",
  "border-right": "border-inline-end",
  "border-left-width": "border-inline-start-width",
  "border-right-width": "border-inline-end-width",
  "border-left-style": "border-inline-start-style",
  "border-right-style": "border-inline-end-style",
  "border-left-color": "border-inline-start-color",
  "border-right-color": "border-inline-end-color",
  "border-top-left-radius": "border-start-start-radius",
  "border-top-right-radius": "border-start-end-radius",
  "border-bottom-left-radius": "border-end-start-radius",
  "border-bottom-right-radius": "border-end-end-radius",
};

/** @hime5 plover.logical-css.sided */
const SIDED: ReadonlySet<string> = new Set(["text-align", "float", "clear"]);

/** @hime5 plover.logical-css.sides */
const SIDES: Readonly<Record<string, string>> = { left: "start", right: "end" };

/** @hime5 plover.logical-css.css-extension */
const CSS_EXTENSION = ".css";

/**
 * @hime5 plover.logical-css.physical
 * @internal
 */
export interface Physical {
  readonly property: string;
  readonly instead: string;
}

const identsOf = (declaration: Declaration): readonly string[] => {
  if (declaration.property !== "custom") {
    return [];
  }
  return pipe(
    declaration.value.value,
    Arr.flatMap((token) => {
      if (token.type === "token" && token.value.type === "ident") {
        return [token.value.value];
      }
      return [];
    }),
  );
};

const sideOf = (declaration: Declaration): Option.Option<string> => {
  if (Predicate.isString(declaration.value)) {
    return Option.some(declaration.value);
  }
  return Arr.head(identsOf(declaration));
};

const propertyOf = (declaration: Declaration): string => {
  if (declaration.property === "custom") {
    return declaration.value.name;
  }
  return declaration.property;
};

const physicalOf = (declaration: Declaration): Option.Option<Physical> => {
  const property = propertyOf(declaration);
  const logical = pipe(
    Rec.get(LOGICAL, property),
    Option.map((instead) => ({ property, instead })),
  );
  if (!SIDED.has(property)) {
    return logical;
  }
  return pipe(
    sideOf(declaration),
    Option.flatMap((side) => Rec.get(SIDES, side)),
    Option.map((instead) => ({ property, instead: `${property}: ${instead}` })),
  );
};

/** @internal */
export const physicalIn = (file: string, code: string): readonly Physical[] => {
  const found: Physical[] = [];
  transform({
    filename: file,
    code: new TextEncoder().encode(code),
    errorRecovery: true,
    visitor: {
      Declaration: (declaration): void => {
        found.push(...Option.toArray(physicalOf(declaration)));
      },
    },
  });
  return Arr.dedupeWith(found, (left, right) => left.property === right.property);
};

const message = (file: string, found: readonly Physical[]): string =>
  `${file} uses physical directions, which break right-to-left locales: ${pipe(
    found,
    Arr.map(({ property, instead }) => `${property} (use ${instead})`),
    Arr.join(", "),
  )}. Tailwind classes have logical names too: ms-/me- for ml-/mr-, ps-/pe- for pl-/pr-, start-/end- for left-/right-, border-s/border-e, rounded-s/rounded-e and text-start/text-end.`;

/**
 * @hime5 plover.logical-css.output
 * @internal
 */
export type Output = Readonly<{ type: string; fileName: string; source?: unknown }>;

/** @internal */
export const cssOf = (output: Output): Option.Option<string> => {
  if (output.type === "asset" && Str.endsWith(CSS_EXTENSION)(output.fileName)) {
    return Option.some(String(output.source));
  }
  return Option.none();
};

const cssReports =
  (check: (file: string, code: string) => readonly string[]) =>
  (bundle: Readonly<Record<string, Output>>): readonly string[] =>
    pipe(
      Rec.values(bundle),
      Arr.flatMap((output) =>
        pipe(
          cssOf(output),
          Option.map((code) => check(output.fileName, code)),
          Option.getOrElse((): readonly string[] => []),
        ),
      ),
    );

const physicalReport = (file: string, code: string): readonly string[] =>
  pipe(
    Option.liftPredicate(physicalIn(file, code), Arr.isReadonlyArrayNonEmpty),
    Option.map((found) => message(file, found)),
    Option.toArray,
  );

/** @internal */
export const reportsOf: (bundle: Readonly<Record<string, Output>>) => readonly string[] =
  cssReports(physicalReport);

/** @internal */
export const logicalCss = (): Plugin => ({
  name: "plover:logical-css",
  enforce: "post",
  generateBundle(_options, bundle): void {
    const reports = reportsOf(bundle);
    if (Arr.isReadonlyArrayNonEmpty(reports)) {
      this.error(checkReport(LOGICAL_CHECK, "dist/client")(reports));
    }
  },
});
