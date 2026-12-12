import { describe, expect, test } from "vite-plus/test";

import { redactString, redactValue } from "./redact.ts";

/** @hime5 cloudflare-logs.redact.test.sample-status */
const SAMPLE_STATUS = 200;

describe("redactString", () => {
  test("strips query strings from full URLs", () => {
    expect(redactString("https://example.com/callback?token=secret&code=123")).toBe(
      "https://example.com/callback",
    );
  });

  test("redacts token= and context= segments while keeping unrelated params", () => {
    expect(redactString("GET /api token=abc123&mode=fast context=xyz")).toBe(
      "GET /api token=***&mode=fast context=***",
    );
  });

  test("strips query portion from non-URL strings containing ?", () => {
    expect(redactString("/oauth/callback?code=secret")).toBe("/oauth/callback");
  });
});

describe("redactValue", () => {
  test("recursively redacts nested objects and arrays while preserving primitives", () => {
    expect(
      redactValue({
        url: "https://masseater.dev/auth?token=abc",
        items: ["token=secret&ok=1", SAMPLE_STATUS, true, false],
        nested: { detail: "context=private" },
      }),
    ).toStrictEqual({
      url: "https://masseater.dev/auth",
      items: ["token=***&ok=1", SAMPLE_STATUS, true, false],
      nested: { detail: "context=***" },
    });
  });
});
