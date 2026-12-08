import { expect, test } from "vite-plus/test";

import { ssrReport } from "./ssr-report.ts";

/** @hime5 plover.ssr-report.test.answered */
const ANSWERED = ["{}", "answered"];

/** @hime5 plover.ssr-report.test.cached */
const CACHED = [["{}", "fast"]];

test("a query the server did not answer within its budget is reported with its component", () => {
  const state = {
    "/Page": { model: {}, queries: { slow: [], fast: ANSWERED } },
    "/Page/Child[a]": { model: {}, queries: { late: [] } },
    "~deferred": ["/Page/Feature"],
    "~query": { Fast: CACHED },
  };

  expect(ssrReport(state)).toStrictEqual({
    deferredQueries: ["/Page.slow", "/Page/Child[a].late"],
    deferredLayers: ["/Page/Feature"],
    static: false,
  });
});

test("a page whose data all arrived reports nothing deferred", () => {
  const state = { "/Page": { model: {}, queries: { fast: ANSWERED } }, "~static": true };

  expect(ssrReport(state)).toStrictEqual({ deferredQueries: [], deferredLayers: [], static: true });
});
