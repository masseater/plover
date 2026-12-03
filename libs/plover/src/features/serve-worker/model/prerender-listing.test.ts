import { expect, test } from "vite-plus/test";

import { listingOf } from "./prerender-listing.ts";

const VIDEO = "https://embed.example";

test("the listing names every path the apps prerender", () => {
  expect(
    listingOf([{ prerender: ["/", "/about"] }, { prerender: ["/app/"] }, {}]).paths,
  ).toStrictEqual(["/", "/about", "/app/"]);
});

test("the listing carries the page headers built from the sources the apps declare", () => {
  const { page } = listingOf([{ prerender: ["/"], csp: { frame: [VIDEO] } }]);

  expect(page["Content-Security-Policy"]).toContain(`frame-src ${VIDEO}`);
  expect(page).not.toHaveProperty("Cross-Origin-Embedder-Policy");
});

test("the listing of apps that declare nothing carries the strict page headers", () => {
  const { page } = listingOf([{ prerender: ["/"] }]);

  expect(page["Content-Security-Policy"]).not.toContain("frame-src");
  expect(page).toHaveProperty("Cross-Origin-Embedder-Policy", "credentialless");
});

test("the listing of a published app points the prerendered pages at its speculation rules", () => {
  const { page } = listingOf([{ prerender: ["/"], published: true }]);

  expect(page).toHaveProperty("Speculation-Rules", `"/_speculation-rules"`);
});
