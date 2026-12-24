import { Option } from "effect";
import { expect, test } from "vite-plus/test";

import { rayOfHeader, rayOfTimings } from "./ray-id.ts";

/** @hime5 plover.ray-id.test.ray */
const RAY = "a6eb13971e81e762";

test("cf-ray の末尾のデータセンターを除き、Cloudflare の span と同じ形にする", () => {
  expect(rayOfHeader(`${RAY}-IAD`)).toStrictEqual(Option.some(RAY));
  expect(rayOfHeader(RAY)).toStrictEqual(Option.some(RAY));
  expect(rayOfHeader(new Headers().get("cf-ray"))).toStrictEqual(Option.none());
  expect(rayOfHeader("")).toStrictEqual(Option.none());
});

test("zone が足した Server-Timing の cfRay から Ray ID を読む", () => {
  expect(
    rayOfTimings([
      {
        serverTiming: [
          { name: "cfCacheStatus", description: "HIT" },
          { name: "cfRay", description: `${RAY}-IAD` },
        ],
      },
    ]),
  ).toStrictEqual(Option.some(RAY));
  expect(rayOfTimings([{ serverTiming: [] }])).toStrictEqual(Option.none());
  expect(rayOfTimings([])).toStrictEqual(Option.none());
});
