import { Option } from "effect";
import { expect, test } from "vite-plus/test";

import { lineOf, logEntryOf, msOfSqlTime, raysOf, spanEntryOf, timelineOf } from "./timeline.ts";

/** @hime5 cloudflare-logs.trace-timeline.test.trace */
const TRACE = "0c57454d498c856c7b32804cf56346f8";

/** @hime5 cloudflare-logs.trace-timeline.test.browser-ray */
const BROWSER_RAY = "a6eb13971e81e762";

/** @hime5 cloudflare-logs.trace-timeline.test.worker-ray */
const WORKER_RAY = "a6ea78af0dc22181";

/** @hime5 cloudflare-logs.trace-timeline.test.otlp-ray */
const OTLP_RAY = "a6e8c8c66e21575e";

/** @hime5 cloudflare-logs.trace-timeline.test.browser-span */
const BROWSER_SPAN = {
  message: "otlp.span",
  rayId: OTLP_RAY,
  attributes: {
    "annotations.traceId": TRACE,
    "annotations.spanName": "GET",
    "annotations.startTimeUnixNano": "1798008824736199999",
    "annotations.endTimeUnixNano": "1798008824739800000",
    "annotations.attributes.cloudflare.ray_id": BROWSER_RAY,
  },
};

/** @hime5 cloudflare-logs.trace-timeline.test.wide-event */
const WIDE_EVENT = {
  message: "wide_event",
  rayId: WORKER_RAY,
  attributes: {
    "annotations.traceId": TRACE,
    "annotations.method": "POST",
    "annotations.route": "/_rpc",
    "annotations.timestampMs": 1798008824750,
    "annotations.durationMs": 12,
  },
};

/** @hime5 cloudflare-logs.trace-timeline.test.edge-span */
const EDGE_SPAN = {
  spanName: "cloudflare_request",
  serviceName: "masseater.dev",
  startTime: "2026-12-23 06:53:44.737",
  durationMs: 2,
  url: "https://med-db.masseater.dev/songs/13556",
  attributes: { "cloudflare.ray_id": BROWSER_RAY },
};

/** @hime5 cloudflare-logs.trace-timeline.test.d1-span */
const D1_SPAN = {
  spanName: "d1_query",
  serviceName: "med-db-web",
  startTime: "2026-12-23 06:53:44.755",
  durationMs: 3.4,
  url: "",
  attributes: { "cloudflare.ray_id": WORKER_RAY, "cloudflare.script_name": "med-db-web" },
};

test("Ray ID は、ブラウザの属性と Worker の wide_event からだけ集め、OTLP を受けた要求の Ray ID は使わない", () => {
  expect(raysOf([BROWSER_SPAN, WIDE_EVENT])).toStrictEqual([BROWSER_RAY, WORKER_RAY]);
});

test("SQL API の UTC の時刻をミリ秒にする", () => {
  expect(msOfSqlTime("2026-12-23 06:53:44.737")).toStrictEqual(
    Option.some(Date.UTC(2026, 11, 23, 6, 53, 44, 737)),
  );
  expect(msOfSqlTime("not a time")).toStrictEqual(Option.none());
});

test("ブラウザ、エッジ、Worker、D1 を開始時刻の順に 1 本に並べる", () => {
  const entries = timelineOf([
    ...Option.toArray(spanEntryOf(D1_SPAN)),
    ...Option.toArray(logEntryOf(WIDE_EVENT)),
    ...Option.toArray(spanEntryOf(EDGE_SPAN)),
    ...Option.toArray(logEntryOf(BROWSER_SPAN)),
  ]);

  expect(entries.map(({ layer, name }) => `${layer} ${name}`)).toStrictEqual([
    "browser GET",
    "edge cloudflare_request https://med-db.masseater.dev/songs/13556",
    "worker POST /_rpc",
    "worker d1_query",
  ]);
  expect(entries.map(lineOf(1798008824736))).toStrictEqual([
    `+0ms 3ms browser GET ray=${BROWSER_RAY}`,
    `+1ms 2ms edge cloudflare_request https://med-db.masseater.dev/songs/13556 ray=${BROWSER_RAY}`,
    `+14ms 12ms worker POST /_rpc ray=${WORKER_RAY}`,
    `+19ms 3ms worker d1_query ray=${WORKER_RAY}`,
  ]);
});
