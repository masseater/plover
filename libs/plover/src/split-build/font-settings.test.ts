import { Array as Arr } from "effect";
import { expect, test } from "vite-plus/test";

import { settingsOf } from "./font-settings.ts";

const addedBy = (sheet: string): ReturnType<typeof settingsOf> => {
  const { features } = settingsOf([]);
  const found = settingsOf([sheet]);
  return {
    features: Arr.difference(found.features, features),
    axes: found.axes,
  };
};

test("the features and axes that the styles use are kept in the subset", () => {
  expect(
    addedBy(
      'td{font-variant-numeric:tabular-nums;font-feature-settings:"ss01"}h1{font-variation-settings:"wght" 640,"wdth" 80}',
    ),
  ).toStrictEqual({ features: ["tnum", "ss01"], axes: ["wght", "wdth"] });
});

test("a style that sets the width keeps the width axis, and a font-face rule or an inherited font does not", () => {
  expect(addedBy("h1{font-stretch:75%}").axes).toStrictEqual(["wdth"]);
  expect(addedBy("h1{font:condensed 12px Brand}").axes).toStrictEqual(["wdth"]);
  expect(
    addedBy('@font-face{font-family:"Brand";font-stretch:25% 151%;src:url(a)}h1{font:inherit}')
      .axes,
  ).toStrictEqual([]);
});
