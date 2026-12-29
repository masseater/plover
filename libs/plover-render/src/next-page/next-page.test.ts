import { Array as Arr, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { nextPage } from "./next-page.ts";

/** @hime5 plover.next-page.test.origin */
const ORIGIN = "https://app.example";

const asked = (next: string): string =>
  nextPage(`${ORIGIN}/sign-in?next=${encodeURIComponent(next)}`);

/** @hime5 plover.next-page.test.pieces */
const PIECES = ["", "/", "\\", "\t", "\n", ".", "@", "?", "#", ":", "%09"];

/** @hime5 plover.next-page.test.starts */
const starts = pipe(
  Arr.cartesianWith(PIECES, PIECES, (first, second) => `${first}${second}`),
  Arr.cartesianWith(PIECES, (start, third) => `${start}${third}`),
  Arr.cartesianWith(PIECES, (start, fourth) => `${start}${fourth}`),
  Arr.dedupe,
);

const landing = (start: string): string => asked(`${start}evil.example`);

test("the page after signing in is always on the app's own origin", () => {
  const strayed = pipe(
    starts,
    Arr.map(landing),
    Arr.filter((page) => new URL(page).origin !== ORIGIN),
  );

  expect(strayed).toStrictEqual([]);
});

test("a path of the app is kept with its query, and anything else goes to the first page", () => {
  expect({
    path: asked("/files/a%2Fb?at=12:30"),
    elsewhere: asked("https://evil.example/"),
    empty: asked(""),
    none: nextPage(`${ORIGIN}/sign-in`),
  }).toStrictEqual({
    path: `${ORIGIN}/files/a%2Fb?at=12:30`,
    elsewhere: `${ORIGIN}/`,
    empty: `${ORIGIN}/`,
    none: `${ORIGIN}/`,
  });
});
