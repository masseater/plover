import { expect, test } from "vite-plus/test";

import { listingOf } from "./prerender-listing.ts";

/** @hime5 plover.prerender-listing.test.video */
const VIDEO = "https://embed.example";

/** @hime5 plover.prerender-listing.test.private */
const PRIVATE = "private";

test("the listing names every path the apps prerender", () => {
  expect(
    listingOf([
      { visibility: PRIVATE, prerender: ["/", "/about"] },
      { visibility: PRIVATE, prerender: ["/app/"] },
      { visibility: PRIVATE },
    ]).paths,
  ).toStrictEqual(["/", "/about", "/app/"]);
});

test("the listing carries the page headers built from the sources the apps declare", () => {
  const { page } = listingOf([{ visibility: PRIVATE, prerender: ["/"], csp: { frame: [VIDEO] } }]);

  expect(page["Content-Security-Policy"]).toContain(`frame-src ${VIDEO}`);
  expect(page).not.toHaveProperty("Cross-Origin-Embedder-Policy");
});

test("the listing of apps that declare nothing carries the strict page headers", () => {
  const { page } = listingOf([{ visibility: PRIVATE, prerender: ["/"] }]);

  expect(page["Content-Security-Policy"]).not.toContain("frame-src");
  expect(page).toHaveProperty("Cross-Origin-Embedder-Policy", "credentialless");
});

test("the listing of a published app points the prerendered pages at its speculation rules", () => {
  const { page } = listingOf([{ visibility: PRIVATE, prerender: ["/"], published: true }]);

  expect(page).toHaveProperty("Speculation-Rules", `"/_speculation-rules"`);
});

test("the listing of a private app keeps its prerendered pages out of the static assets", () => {
  expect(listingOf([{ visibility: PRIVATE, prerender: ["/"] }]).guarded).toBe(true);
});
