import { layer } from "@effect/vitest";
import { Array as Arr, Effect, Layer, Option, Schema, pipe } from "effect";
import { expect } from "vite-plus/test";

import {
  Gamut,
  colorText,
  contrastBetween,
  fittedIn,
  hexOf,
  hslToRgb,
  hsvToRgb,
  isInGamut,
  mixedColor,
  oklchToRgb,
  p3ToRgb,
  parseColor,
  rgbToHsl,
  rgbToHsv,
  rgbToOklch,
  rgbToP3,
} from "./index.ts";
import type { Rgb } from "./index.ts";

/** @hime5 dorvelin.color.test.share */
const Share = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 1 }));

/** @hime5 dorvelin.color.test.any-color */
const AnyColor = Schema.Struct({ red: Share, green: Share, blue: Share, alpha: Share });

/** @hime5 dorvelin.color.test.digits */
const DIGITS = { exact: 5, rough: 3 };

/** @hime5 dorvelin.color.test.white */
const WHITE = { red: 1, green: 1, blue: 1, alpha: 1 };

/** @hime5 dorvelin.color.test.black */
const BLACK = { red: 0, green: 0, blue: 0, alpha: 1 };

/** @hime5 dorvelin.color.test.vivid */
const VIVID = { red: 1.2, green: -0.1, blue: 0.05, alpha: 1 };

/** @hime5 dorvelin.color.test.texts */
const TEXTS = [
  { text: "#36c", hex: "#3366cc" },
  { text: "#3366cc80", hex: "#3366cc80" },
  { text: "rgb(51, 102, 204)", hex: "#3366cc" },
  { text: "rgb(20% 40% 80% / 0.5)", hex: "#3366cc80" },
  { text: "hsl(220 60% 50%)", hex: "#3366cc" },
];

/** @hime5 dorvelin.color.test.wrong-texts */
const WRONG = [{ text: "" }, { text: "#12" }, { text: "rgb(1, 2)" }, { text: "blueish" }];

const expectNear = (color: Rgb, wanted: Rgb, digits: number): void => {
  expect(color.red).toBeCloseTo(wanted.red, digits);
  expect(color.green).toBeCloseTo(wanted.green, digits);
  expect(color.blue).toBeCloseTo(wanted.blue, digits);
  expect(color.alpha).toBeCloseTo(wanted.alpha, digits);
};

layer(Layer.empty)("color", (it) => {
  it.prop("comes back from HSV and HSL", [AnyColor], ([color]) => {
    expectNear(hsvToRgb(rgbToHsv(color)), color, DIGITS.exact);
    expectNear(hslToRgb(rgbToHsl(color)), color, DIGITS.exact);
  });

  it.prop("comes back from OKLCH and Display P3", [AnyColor], ([color]) => {
    expectNear(oklchToRgb(rgbToOklch(color)), color, DIGITS.rough);
    expectNear(p3ToRgb(rgbToP3(color)), color, DIGITS.rough);
  });

  it.prop("mixes from one color to the other", [AnyColor, AnyColor], ([from, to]) => {
    const [first, last] = pipe(
      [BLACK, WHITE],
      Arr.map(({ red }) => mixedColor(from, to, red)),
    );

    expectNear(first ?? WHITE, from, DIGITS.rough);
    expectNear(last ?? WHITE, to, DIGITS.rough);
  });

  it.effect("pulls a vivid color into the gamut", () =>
    Effect.sync(() => {
      const fitted = fittedIn(VIVID, Gamut.enums.srgb);

      expect([
        isInGamut(VIVID, Gamut.enums.srgb),
        isInGamut(fitted, Gamut.enums.srgb),
      ]).toStrictEqual([false, true]);
    }),
  );

  it.effect("measures contrast as WCAG does", () =>
    Effect.sync(() => {
      const contrast = { value: contrastBetween(WHITE, BLACK), wanted: 21 };

      expect(contrast.value).toBeCloseTo(contrast.wanted, DIGITS.rough);
    }),
  );
});

layer(Layer.empty)("color text", (it) => {
  it.effect.each(TEXTS)("reads $text", ({ text, hex }) =>
    Effect.sync(() => {
      expect(pipe(parseColor(text), Option.map(hexOf))).toStrictEqual(Option.some(hex));
    }),
  );

  it.effect.each(WRONG)("refuses '$text'", ({ text }) =>
    Effect.sync(() => {
      expect(parseColor(text)).toStrictEqual(Option.none());
    }),
  );

  it.prop("reads every format it writes", [AnyColor], ([given]) => {
    const color = { ...given, alpha: 1 };
    const [hex, rgb, hsl, oklch] = pipe(
      ["hex", "rgb", "hsl", "oklch"] as const,
      Arr.map((format) => pipe(colorText(color, format), parseColor, Option.map(hexOf))),
    );

    expect([hex, rgb]).toStrictEqual([Option.some(hexOf(color)), Option.some(hexOf(color))]);
    expect([hsl, oklch]).toMatchObject([{ _tag: "Some" }, { _tag: "Some" }]);
  });
});
