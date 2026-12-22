import { layer } from "@effect/vitest";
import { Effect, Record as Rec } from "effect";
import { expect } from "vite-plus/test";

import { SCENES } from "./gallery.ts";
import { acted, lines } from "./operate.ts";
import { stageBrowser, staged } from "./stage-page.ts";

/** @hime5 dorvelin.stage.accessibility-timeout */
const TIMEOUT = 60_000;

/** @hime5 dorvelin.stage.together */
const TOGETHER = { concurrent: true, timeout: TIMEOUT };

/** @hime5 dorvelin.stage.opened-by */
const OPENED = [
  ["alertDialog", "Leave", "set"],
  ["autocomplete", "autocomplete-1", "open"],
  ["combobox", "combobox-1", "open"],
  ["contextMenu", "report.pdf", "set"],
  ["datePicker", "date-picker-1", "open"],
  ["dateRangePicker", "Stay", "open"],
  ["dialog", "Open", "set"],
  ["drawer", "Filter", "set"],
  ["menu", "Actions", "set"],
  ["popover", "Sharing", "set"],
  ["previewCard", "preview-card-1", "set"],
  ["searchSelect", "Owner", "open"],
  ["select", "select-1", "open"],
  ["tooltip", "Find", "set"],
] as const;

layer(stageBrowser, { excludeTestServices: true, timeout: TIMEOUT })("accessibility", (it) => {
  it.effect.each(Rec.keys(SCENES))(
    "%s passes WCAG 2.2 AA",
    (scene) =>
      Effect.gen(function* passes() {
        const page = yield* staged(scene);
        yield* Effect.sleep("60 millis");

        const broken = yield* lines(page, "violations");

        expect(broken).toStrictEqual([]);
      }),
    TOGETHER,
  );

  it.effect.each(OPENED)(
    "%s passes WCAG 2.2 AA while it is open",
    ([scene, part, action]) =>
      Effect.gen(function* passes() {
        const page = yield* staged(scene);
        const { ok } = yield* acted(page, [{ part, action, value: true }]);
        yield* Effect.sleep("60 millis");

        const broken = yield* lines(page, "violations");

        expect([ok, broken]).toStrictEqual([true, []]);
      }),
    TOGETHER,
  );
});
