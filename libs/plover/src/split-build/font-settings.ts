import { Array as Arr, Record as Rec, pipe } from "effect";
import { transform } from "lightningcss";
import type { Declaration } from "lightningcss";

/** @hime5 plover.font-settings.default-features */
const DEFAULT_FEATURES = [
  "ccmp",
  "locl",
  "mark",
  "mkmk",
  "rlig",
  "liga",
  "clig",
  "calt",
  "kern",
  "halt",
  "chws",
] as const;

/** @hime5 plover.font-settings.vertical-features */
const VERTICAL_FEATURES = ["vert", "vrt2", "vkrn", "vhal", "vchw"] as const;

/** @hime5 plover.font-settings.features-by-keyword */
const FEATURES_BY_KEYWORD: Readonly<Record<string, readonly string[]>> = {
  "tabular-nums": ["tnum"],
  "proportional-nums": ["pnum"],
  "lining-nums": ["lnum"],
  "oldstyle-nums": ["onum"],
  "slashed-zero": ["zero"],
  "diagonal-fractions": ["frac"],
  "stacked-fractions": ["afrc"],
  "small-caps": ["smcp"],
  "all-small-caps": ["smcp", "c2sc"],
  "proportional-width": ["pwid"],
  "full-width": ["fwid"],
  "vertical-rl": VERTICAL_FEATURES,
  "vertical-lr": VERTICAL_FEATURES,
};

/** @hime5 plover.font-settings.feature-settings */
const FEATURE_SETTINGS = "font-feature-settings";

/** @hime5 plover.font-settings.variation-settings */
const VARIATION_SETTINGS = "font-variation-settings";

/** @hime5 plover.font-settings.width-axis */
const WIDTH_AXIS = "wdth";

/**
 * @hime5 plover.font-settings.font-settings
 * @internal
 */
export interface FontSettings {
  readonly features: readonly string[];
  readonly axes: readonly string[];
}

type Custom = Extract<Declaration, { readonly property: "custom" }>["value"];

const isWide = (declaration: Declaration): boolean => {
  if (declaration.property === "font") {
    const { stretch } = declaration.value;
    return stretch.type !== "keyword" || stretch.value !== "normal";
  }
  return declaration.property === "font-stretch";
};

const wordsIn = (type: "ident" | "string", { value }: Custom): readonly string[] =>
  pipe(
    value,
    Arr.flatMap((token) => {
      if (token.type === "token" && token.value.type === type) {
        return [token.value.value];
      }
      return [];
    }),
  );

const customSettings = (custom: Custom): FontSettings => {
  const words = wordsIn("string", custom);
  if (custom.name === VARIATION_SETTINGS) {
    return { features: [], axes: words };
  }
  if (custom.name === FEATURE_SETTINGS) {
    return { features: words, axes: [] };
  }
  const features = pipe(
    wordsIn("ident", custom),
    Arr.map((word) => Rec.get(FEATURES_BY_KEYWORD, word)),
    Arr.getSomes,
    Arr.flatten,
  );
  return { features, axes: [] };
};

/** @internal */
export const settingsOf = (sheets: readonly string[]): FontSettings => {
  const features: string[] = [...DEFAULT_FEATURES];
  const axes: string[] = [];
  for (const sheet of sheets) {
    transform({
      filename: "app.css",
      code: new TextEncoder().encode(sheet),
      errorRecovery: true,
      visitor: {
        Declaration: (declaration): void => {
          if (isWide(declaration)) {
            axes.push(WIDTH_AXIS);
          }
          if (declaration.property === "custom") {
            const found = customSettings(declaration.value);
            features.push(...found.features);
            axes.push(...found.axes);
          }
        },
      },
    });
  }
  return { features: Arr.dedupe(features), axes: Arr.dedupe(axes) };
};
