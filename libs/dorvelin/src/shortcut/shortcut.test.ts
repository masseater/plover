import { layer } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { expect } from "vite-plus/test";

import { shortcutAttribute, shortcutText } from "./shortcut.ts";

/** @hime5 dorvelin.shortcut.test.rows */
const ROWS = [
  { mac: true, text: "⇧⌘K", spoken: "Shift+Meta+k" },
  { mac: false, text: "Ctrl+Shift+K", spoken: "Control+Shift+k" },
];

layer(Layer.empty)("shortcut", (it) => {
  it.effect.each(ROWS)("writes $text", ({ mac, text, spoken }) =>
    Effect.sync(() => {
      const keys = { key: "k", mod: true, shift: true };

      expect([shortcutText(keys, mac), shortcutAttribute(keys, mac)]).toStrictEqual([text, spoken]);
    }),
  );
});
