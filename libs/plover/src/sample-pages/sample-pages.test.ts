import { Array as Arr, Option } from "effect";
import { expect, test } from "vite-plus/test";

import { sampleOf, sampledPages, visitedPages } from "./sample-pages.ts";

/** @hime5 plover.sample-pages.test.routes */
const ROUTES = ["/", "/songs/new", "/songs/:id", "/people/:id/videos"];

/** @hime5 plover.sample-pages.test.pages */
const PAGES = [
  "/",
  "/songs/new",
  "/songs/1",
  "/songs/2",
  "/songs/3",
  "/people/7/videos",
  "/people/8/videos",
];

/** @hime5 plover.sample-pages.test.songs */
const SONGS = ["/songs/1", "/songs/2", "/songs/3"];

/** @hime5 plover.sample-pages.test.seed */
const SEED = 42;

/** @hime5 plover.sample-pages.test.negative-seed */
const NEGATIVE_SEED = -1_057_543_804;

const sampleFor = sampleOf(ROUTES, SEED)(PAGES);

test("a sample keeps the pages without parameters and one page for each route with them", () => {
  const sample = sampledPages(ROUTES, SEED)(PAGES);
  const song = Option.toArray(sampleFor("/songs/:id"));
  const person = Option.toArray(sampleFor("/people/:id/videos"));

  expect(new Set(sample)).toStrictEqual(new Set(["/", "/songs/new", ...song, ...person]));
});

test("the sample depends on the seed and the pages, not on their order", () => {
  const reversed = sampledPages(ROUTES, SEED)(Arr.reverse(PAGES));
  const ordered = sampledPages(ROUTES, SEED)(PAGES);

  expect(new Set(reversed)).toStrictEqual(new Set(ordered));
});

test("a route with parameters stands for a page it matches, and a route without them for itself", () => {
  expect(sampleFor("/songs/new")).toStrictEqual(Option.some("/songs/new"));
  expect(Option.exists(sampleFor("/songs/:id"), (page) => Arr.contains(SONGS, page))).toBe(true);
  expect(sampleOf(ROUTES, SEED)(["/"])("/songs/:id")).toStrictEqual(Option.none());
});

test.each([SEED, NEGATIVE_SEED])(
  "the oracle visits each route without parameters and the pages the sample build prerenders, with seed %i",
  (seed) => {
    expect(new Set(visitedPages(ROUTES, seed)(SONGS))).toStrictEqual(
      new Set(["/", "/songs/new", ...sampledPages(ROUTES, seed)(SONGS)]),
    );
  },
);
