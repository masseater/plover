import { expect, test } from "vite-plus/test";

import { checkedPage, pageProblems, untranslatedIn } from "./page-checks.ts";

/** @hime5 plover.split-build.page-checks.test.one-heading */
const ONE_HEADING = '<main id="main"><h1>Heading</h1></main>';

const page = (title: string): string =>
  `<html><head><title data-eui>${title}</title><meta name="description" content="About" data-eui></head><body>${ONE_HEADING}</body></html>`;

/** @hime5 plover.split-build.page-checks.test.home */
const home = checkedPage("/", page("Home"));

/** @hime5 plover.split-build.page-checks.test.bare */
const bare = checkedPage("/bare", "<html><body></body></html>");

/** @hime5 plover.split-build.page-checks.test.page-a */
const pageA = checkedPage("/a", page("Same"));

/** @hime5 plover.split-build.page-checks.test.page-with-same-title */
const pageWithSameTitle = checkedPage("/b", page("Same"));

test("a page with a title, a description and one heading has no problem", () => {
  expect(pageProblems([home])).toStrictEqual([]);
});

test("the build names the page that lacks a title or a description, or has no single heading", () => {
  expect(pageProblems([bare])).toStrictEqual([
    "/bare has no <title>. Give the route a title in head.",
    "/bare has no description. Give the route a description in head.",
    "/bare has 0 <h1> elements. A page has exactly one.",
    '/bare has 0 <main> elements. A page has exactly one, <main id="main">, drawn with Main from @r_masseater/plover/ui.',
  ]);
});

test("a page with two main landmarks or a fixed width wider than a phone fails the build", () => {
  const html = `<html><head><title>Wide</title><meta name="description" content="About"></head><body><main id="main"><h1>Wide</h1><div style="color: red; min-width: 640px">x</div></main><main></main></body></html>`;

  expect(checkedPage("/wide", html).problems).toStrictEqual([
    '/wide has 2 <main> elements. A page has exactly one, <main id="main">, drawn with Main from @r_masseater/plover/ui.',
    '/wide has <div style="color: red; min-width: 640px">x</div> fixed wider than 320px, which breaks a 320px wide screen. Size it with the layout parts of @r_masseater/plover/ui.',
  ]);
});

test("two pages that share a title are named together", () => {
  expect(pageProblems([pageA, pageWithSameTitle])).toStrictEqual([
    '/a, /b share the title "Same". Give each page its own title.',
  ]);
});

const pictured = (image: string): string =>
  `<html><head><title>Photo</title><meta name="description" content="About"></head><body>${ONE_HEADING}${image}</body></html>`;

/** @hime5 plover.split-build.page-checks.test.unsized */
const UNSIZED = '<img src="a.png" alt="A">';

/** @hime5 plover.split-build.page-checks.test.sized */
const SIZED = '<img src="a.png" alt="A" width="1" height="1">';

/** @hime5 plover.split-build.page-checks.test.unsized-page */
const unsized = checkedPage("/photo", pictured(UNSIZED));

/** @hime5 plover.split-build.page-checks.test.sized-page */
const sized = checkedPage("/photo", pictured(SIZED));

test("an image without its size is named", () => {
  expect(pageProblems([unsized])).toStrictEqual([
    `/photo has ${UNSIZED} without width and height. Give every image its size.`,
  ]);
});

test("an image with its size passes", () => {
  expect(pageProblems([sized])).toStrictEqual([]);
});

test("x-pseudo text inside marks passes, nested marks included, and bare text is named", () => {
  const html =
    '<html><body><p>[!! [!! 5.0 !!] ŝéçöñðš~~ !!]</p><p translate="no">Ann</p><p>Raw</p></body></html>';

  expect(untranslatedIn("/p", html)).toStrictEqual([
    '/p shows "Raw" untranslated in the x-pseudo locale. Show it through the app\'s defineMessages catalog, a format function or verbatim, or mark user content with translate="no".',
  ]);
});
