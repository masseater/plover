import { expect, test } from "vite-plus/test";

import { elementsOf } from "./html-ast.ts";
import { vitalsProblems } from "./vitals-checks.ts";

const problemsOf = (body: string): readonly string[] =>
  vitalsProblems("/p", elementsOf(`<html><body>${body}</body></html>`));

test("a video, a frame or a drawing without its size fails the build", () => {
  expect(
    problemsOf('<video src="a.mp4"></video><iframe src="/x"></iframe><svg><svg></svg></svg>'),
  ).toStrictEqual([
    '/p has <video src="a.mp4"></video> without its size, so the page shifts when it loads. Give it width and height, an aspect-ratio, or an svg a viewBox.',
    '/p has <iframe src="/x"></iframe> without its size, so the page shifts when it loads. Give it width and height, an aspect-ratio, or an svg a viewBox.',
    "/p has <svg><svg></svg></svg> without its size, so the page shifts when it loads. Give it width and height, an aspect-ratio, or an svg a viewBox.",
  ]);
});

test("sized media pass", () => {
  expect(
    problemsOf(
      '<video width="16" height="9"></video><iframe style="aspect-ratio: 16 / 9"></iframe><svg viewBox="0 0 1 1"></svg>',
    ),
  ).toStrictEqual([]);
});

test("the first image of main must load first, and later ones may wait", () => {
  expect({
    lazy: problemsOf('<main><img src="a.png" loading="lazy"><img src="b.png"></main>'),
    eager: problemsOf(
      '<img src="logo.png"><main><img src="a.png" fetchpriority="high"><img src="b.png" loading="lazy"></main>',
    ),
  }).toStrictEqual({
    lazy: [
      '/p shows <img src="a.png" loading="lazy"> first in <main> without fetchpriority="high", which delays the largest paint. Give the first Image of the page priority: "high".',
    ],
    eager: [],
  });
});
