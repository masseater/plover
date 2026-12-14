import { describe, expect, it } from "vite-plus/test";

import { KEPT_DAYS, uploadsOf } from "./map-uploads.ts";

/** @hime5 plover.map-uploads-test.day */
const DAY = 86_400_000;

/** @hime5 plover.map-uploads-test.today */
const TODAY = 100;
/** @hime5 plover.map-uploads-test.now */
const NOW = TODAY * DAY;

describe("uploadsOf", () => {
  it("puts new and changed keys and marks every listed key as seen", () => {
    const uploads = uploadsOf(
      { "assets/a.js.map": "a2", "assets/b.js.map": "b1", "assets/c.js.map": "c1" },
      {
        "assets/a.js.map": { hash: "a1", seen: NOW - DAY },
        "assets/b.js.map": { hash: "b1", seen: NOW - DAY },
      },
      NOW,
    );

    expect(uploads.puts).toStrictEqual(["assets/a.js.map", "assets/c.js.map"]);
    expect(uploads.deletes).toStrictEqual([]);
    expect(uploads.entries).toStrictEqual({
      "assets/a.js.map": { hash: "a2", seen: NOW },
      "assets/b.js.map": { hash: "b1", seen: NOW },
      "assets/c.js.map": { hash: "c1", seen: NOW },
    });
  });

  it("keeps an unlisted key for 30 days after it was last listed, then deletes it", () => {
    const uploads = uploadsOf(
      {},
      {
        "assets/young.js.map": { hash: "y", seen: NOW - KEPT_DAYS * DAY },
        "assets/old.js.map": { hash: "o", seen: NOW - KEPT_DAYS * DAY - DAY },
      },
      NOW,
    );

    expect(uploads.puts).toStrictEqual([]);
    expect(uploads.deletes).toStrictEqual(["assets/old.js.map"]);
    expect(uploads.entries).toStrictEqual({
      "assets/young.js.map": { hash: "y", seen: NOW - KEPT_DAYS * DAY },
    });
  });
});
