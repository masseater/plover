import { layer } from "@effect/vitest";
import { Array as Arr, Effect, Layer, Schema, pipe } from "effect";
import { expect } from "vite-plus/test";

import { pageItems } from "./pagination.ts";
import type { PageItem } from "./pagination.ts";

const drawn = (items: readonly PageItem[]): string =>
  pipe(
    items,
    Arr.map((item) => {
      if (item.kind === "page") {
        return String(item.page);
      }
      return "-";
    }),
    Arr.join(" "),
  );

/** @hime5 dorvelin.pagination.test.rows */
const ROWS = [
  { page: 1, pages: 1, items: "1" },
  { page: 1, pages: 10, items: "1 2 3 4 5 - 10" },
  { page: 5, pages: 10, items: "1 - 4 5 6 - 10" },
  { page: 10, pages: 10, items: "1 - 6 7 8 9 10" },
  { page: 2, pages: 5, items: "1 2 3 4 5" },
];

/** @hime5 dorvelin.pagination.test.count */
const Count = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 200 }));

layer(Layer.empty)("page items", (it) => {
  it.effect.each(ROWS)("draws page $page of $pages", ({ page, pages, items }) =>
    Effect.sync(() => {
      expect(drawn(pageItems({ page, pages }))).toBe(items);
    }),
  );

  it.prop("keeps its width while the page changes", [Count], ([pages]) => {
    const lengths = pipe(
      Arr.makeBy(pages, (index) => pageItems({ page: index + Number(true), pages })),
      Arr.map(Arr.length),
      Arr.dedupe,
    );

    expect(lengths).toHaveLength(Number(true));
  });
});
