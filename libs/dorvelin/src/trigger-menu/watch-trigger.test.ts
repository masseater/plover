import { layer } from "@effect/vitest";
import { Effect, Layer, Option } from "effect";
import { expect } from "vite-plus/test";

import { triggerIn } from "./watch-trigger.ts";

/** @hime5 dorvelin.trigger-menu.test.found */
const FOUND = [
  { text: "Hi @bo", start: 6, end: 6, found: { mark: "@", query: "bo", start: 3, end: 6 } },
  { text: "/", start: 1, end: 1, found: { mark: "/", query: "", start: 0, end: 1 } },
];

/** @hime5 dorvelin.trigger-menu.test.quiet */
const QUIET = [
  { text: "a@bo", start: 4, end: 4 },
  { text: "@bo and", start: 7, end: 7 },
  { text: "@bo", start: 0, end: 3 },
];

layer(Layer.empty)("trigger", (it) => {
  it.effect.each(FOUND)("finds a trigger in '$text'", ({ found, ...caret }) =>
    Effect.sync(() => {
      expect(triggerIn(["@", "/"], caret)).toStrictEqual(Option.some(found));
    }),
  );

  it.effect.each(QUIET)("finds none in '$text' at $start", (caret) =>
    Effect.sync(() => {
      expect(triggerIn(["@", "/"], caret)).toStrictEqual(Option.none());
    }),
  );
});
