import { Option, Struct } from "effect";
import { expect, test } from "vite-plus/test";

import { defaultSpec, pickOf } from "./spec.ts";

/** @hime5 plover.theme-tuner.spec.test.own-color */
const OWN = { lightness: 0.7, chroma: 0.1, hue: 30 };

/** @hime5 plover.theme-tuner.spec.test.no-color */
const NO_COLOR = Option.getOrNull(Option.none<string>());

test("a pick lists every color of the app that the seed does not make", () => {
  const spec = defaultSpec();
  const { light } = spec;
  const own = {
    ...light,
    ring: OWN,
    card: { ...light.card, border: OWN },
    warning: Struct.omit(light.warning, ["text"]),
  };

  expect(pickOf({ ...spec, light: own }).colorsBesidesSeed).toStrictEqual([
    { mode: "light", name: "ring", color: OWN },
    { mode: "light", name: "card", side: "border", color: OWN },
    { mode: "light", name: "warning", side: "text", color: NO_COLOR },
  ]);
});
