import { Array as Arr, Option } from "effect";
import { expect, test } from "vite-plus/test";

import { fingerprintOf } from "./fingerprint.ts";
import { framesOf } from "./frames.ts";
import type { Frame } from "./frames.ts";
import { clientMapKey, workerMapModule } from "./map-keys.ts";

/** @hime5 plover.source-maps.test.absent */
const ABSENT = Option.getOrUndefined(Option.none<string>());

/** @hime5 plover.source-maps.test.firefox-frames */
const FIREFOX_FRAMES = 2;

/** @hime5 plover.source-maps.test.worker-modules */
const WORKER_MODULES = ["dist/ssr/index.js", "dist/ssr/assets/x.js", "assets/x.js"];

test("a client frame becomes the key of its map from the base", () => {
  expect([
    clientMapKey("/docs/", "https://masseater.dev/docs/assets/index-AbC.js"),
    clientMapKey("/", "https://app.dev/assets/index-AbC.js"),
    clientMapKey("/docs/", "assets/index-AbC.js"),
    clientMapKey("/docs/", "https://masseater.dev/other/assets/index-AbC.js"),
  ]).toStrictEqual([
    Option.some("assets/index-AbC.js.map"),
    Option.some("assets/index-AbC.js.map"),
    Option.some("assets/index-AbC.js.map"),
    Option.none(),
  ]);
});

test("a Worker frame takes the map of the longest module that ends its path", () => {
  expect([
    workerMapModule("file:///bundle/dist/ssr/assets/x.js", WORKER_MODULES),
    workerMapModule("file:///tmp/run/assets/x.js", ["index.js", "assets/x.js"]),
    workerMapModule("file:///bundle/elsewhere.js", WORKER_MODULES),
  ]).toStrictEqual([
    Option.some("dist/ssr/assets/x.js.map"),
    Option.some("assets/x.js.map"),
    Option.none(),
  ]);
});

/** @hime5 plover.source-maps.test.mixed-stack */
const MIXED_STACK = Arr.join(
  [
    "PloverServerRejected: HTTP 400 TodoService.add",
    '{"url":"https://a.dev/x:1:2"}',
    "tagOf@https://a.dev/assets/index-AbC.js:1:100",
    "@https://a.dev/assets/index-AbC.js:1:200",
    "    at TodoList.view (makeSpan@https://a.dev/assets/index-AbC.js:1:444) {",
    "  [cause]: HttpClientError: GET https://a.dev/api:3:4",
    "    at async Promise.all (index 0)",
    "    at run (https://a.dev/assets/index-AbC.js:1:555)",
    "}",
  ],
  "\n",
);

test("a stack mixing the forms of the engines keeps every placed frame and skips headings and bodies", () => {
  const frames = framesOf({
    type: "PloverServerRejected",
    message: 'HTTP 400 TodoService.add\n{"url":"https://a.dev/x:1:2"}',
    stacktrace: MIXED_STACK,
  });

  expect(
    Arr.map(({ file, line, column }: Frame) => `${file}:${line}:${column}`)(frames),
  ).toStrictEqual([
    "https://a.dev/assets/index-AbC.js:1:100",
    "https://a.dev/assets/index-AbC.js:1:200",
    "https://a.dev/assets/index-AbC.js:1:444",
    "https://a.dev/assets/index-AbC.js:1:555",
  ]);
});

test("a Firefox stack without a heading keeps the frame where it was thrown", () => {
  const frames = framesOf({
    type: "TypeError",
    message: "todo.meta is undefined",
    stacktrace:
      "tagOf@https://a.dev/assets/index-AbC.js:1:100\n@https://a.dev/assets/index-AbC.js:1:200",
  });

  expect(Arr.length(frames)).toBe(FIREFOX_FRAMES);
});

test("the fingerprint ignores the message after its first line and follows the frames", () => {
  const base = { type: "TypeError", stacktrace: "TypeError: a\n    at f (https://a.dev/x.js:1:1)" };
  const other = {
    type: "TypeError",
    stacktrace: "TypeError: a\n    at f (https://a.dev/x.js:1:2)",
  };

  expect([
    fingerprintOf({ ...base, message: "a\nbody 1" }) ===
      fingerprintOf({ ...base, message: "a\nbody 2" }),
    fingerprintOf({ ...base, message: "a" }) === fingerprintOf({ ...other, message: "a" }),
    fingerprintOf({ type: ABSENT, message: "x", stacktrace: ABSENT }) ===
      fingerprintOf({ type: "(no type)", message: "x", stacktrace: ABSENT }),
  ]).toStrictEqual([true, false, true]);
});
