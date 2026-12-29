import { Array as Arr, Option, Record as Rec, pipe } from "effect";

import { masked, painted } from "#/paints/index.ts";

import type { Plan } from "./plan.ts";

/**
 * @hime5 plover.plover-act.paint-names.box-paints
 * @internal
 */
export const BOX_PAINTS: Readonly<Record<string, string>> = {
  "background-image": "none",
  "background-size": "auto",
  "background-position": "0% 0%",
  "background-repeat": "repeat",
  "background-clip": "border-box",
  "mask-image": "none",
  "mask-size": "auto",
  "mask-position": "0% 0%",
  "mask-repeat": "repeat",
  "clip-path": "none",
  filter: "none",
  "backdrop-filter": "none",
  "mix-blend-mode": "normal",
  isolation: "auto",
  "box-shadow": "none",
  "overflow-x": "visible",
  "object-fit": "fill",
  "object-position": "50% 50%",
  "border-top-left-radius": "0px",
  "border-top-right-radius": "0px",
  "border-bottom-right-radius": "0px",
  "border-bottom-left-radius": "0px",
};

/**
 * @hime5 plover.plover-act.paint-names.text-paints
 * @internal
 */
export const TEXT_PAINTS: Readonly<Record<string, string>> = {
  "font-family": "",
  "font-weight": "400",
  "font-style": "normal",
  "font-stretch": "100%",
  "font-variant-numeric": "normal",
  "font-feature-settings": "normal",
  "font-variation-settings": "normal",
  "letter-spacing": "normal",
  "word-spacing": "0px",
  "text-align": "start",
  "text-shadow": "none",
  "text-transform": "none",
  "text-emphasis-style": "none",
  "writing-mode": "horizontal-tb",
  "word-break": "normal",
  "overflow-wrap": "normal",
  "line-break": "auto",
  "text-wrap-style": "auto",
  "paint-order": "normal",
};

/**
 * @hime5 plover.plover-act.paint-names.shipped-names
 * @internal
 */
export const SHIPPED: Readonly<Record<string, string>> = {
  "overflow-x": "overflow",
  "border-top-left-radius": "border-start-start-radius",
  "border-top-right-radius": "border-start-end-radius",
  "border-bottom-right-radius": "border-end-end-radius",
  "border-bottom-left-radius": "border-end-start-radius",
};

/** @hime5 plover.plover-act.paint-names.aligned */
const ALIGNED: Readonly<Record<string, string>> = { left: "start", right: "end" };

/**
 * @hime5 plover.plover-act.paint-names.masked-names
 * @internal
 */
export const MASKED: ReadonlySet<string> = new Set(["mask-image"]);

/** @internal */
export const wordOf =
  ({ palette, fonts }: Plan, name: string) =>
  (text: string): Option.Option<string> => {
    if (MASKED.has(name)) {
      return Option.some(masked(text));
    }
    if (name === "text-align") {
      return Option.some(ALIGNED[text] ?? text);
    }
    if (name === "font-family") {
      return pipe(
        Rec.toEntries(fonts),
        Arr.findFirst(([, family]) => family === text),
        Option.map(([token]) => `var(${token})`),
      );
    }
    return Option.some(painted(palette)(text));
  };

/**
 * @hime5 plover.plover-act.paint-names.underline-looks
 * @internal
 */
export const UNDERLINE_LOOKS = [
  "text-decoration-line",
  "text-decoration-color",
  "text-decoration-style",
  "text-decoration-thickness",
] as const;

/**
 * @hime5 plover.plover-act.paint-names.text-looks
 * @internal
 */
export const TEXT_LOOKS: ReadonlySet<string> = new Set([
  ...Rec.keys(TEXT_PAINTS),
  "color",
  "font-size",
  "line-height",
  "white-space-collapse",
  "text-wrap-mode",
  ...UNDERLINE_LOOKS,
  "-webkit-text-stroke-width",
  "-webkit-text-stroke-color",
]);
