import { DateTime, Option } from "effect";
import { describe, expect, test } from "vite-plus/test";

import { TELEMETRY_RETENTION_MS, archiveDatePrefixes, splitTimeWindow } from "./window.ts";

const utcMillis = (iso: string): number => DateTime.toEpochMillis(DateTime.makeUnsafe(iso));

/** @hime5 cloudflare-logs.window.test.now */
const NOW = utcMillis("2026-12-11T12:00:00Z");

/** @hime5 cloudflare-logs.window.test.hour-ms */
const HOUR_MS = 3_600_000;

/** @hime5 cloudflare-logs.window.test.two-hours-ms */
const TWO_HOURS_MS = 7_200_000;

/** @hime5 cloudflare-logs.window.test.three-hours-ms */
const THREE_HOURS_MS = 10_800_000;

/** @hime5 cloudflare-logs.window.test.day-ms */
const DAY_MS = 86_400_000;

/** @hime5 cloudflare-logs.window.test.ten-days-ms */
const TEN_DAYS_MS = 864_000_000;

/** @hime5 cloudflare-logs.window.test.twenty-days-ms */
const TWENTY_DAYS_MS = 1_728_000_000;

describe("splitTimeWindow", () => {
  test("queries only telemetry when window is within retention", () => {
    const from = NOW - TWO_HOURS_MS;
    const result = splitTimeWindow({ from, to: NOW, now: NOW });

    expect(result).toStrictEqual({
      telemetry: Option.some({ from, to: NOW }),
      archive: Option.none(),
    });
  });

  test("queries both archive and telemetry with no gap across retention boundary", () => {
    const retentionStart = NOW - TELEMETRY_RETENTION_MS;
    const from = NOW - TEN_DAYS_MS;
    const result = splitTimeWindow({ from, to: NOW, now: NOW });

    expect(result).toStrictEqual({
      telemetry: Option.some({ from: retentionStart, to: NOW }),
      archive: Option.some({ from, to: retentionStart }),
    });
  });

  test("queries only archive when entire window is older than retention", () => {
    const from = NOW - TWENTY_DAYS_MS;
    const to = NOW - TEN_DAYS_MS;
    const result = splitTimeWindow({ from, to, now: NOW });

    expect(result).toStrictEqual({
      telemetry: Option.none(),
      archive: Option.some({ from, to }),
    });
  });

  test("includes archive for recent window when includeArchiveForRecent is enabled", () => {
    const from = NOW - THREE_HOURS_MS;
    const result = splitTimeWindow({ from, to: NOW, now: NOW, includeArchiveForRecent: true });

    expect(result).toStrictEqual({
      telemetry: Option.some({ from, to: NOW }),
      archive: Option.some({ from, to: NOW }),
    });
  });
});

describe("splitTimeWindow edge cases", () => {
  test("returns none for both when from is after to", () => {
    const result = splitTimeWindow({ from: NOW, to: NOW - HOUR_MS, now: NOW });

    expect(result).toStrictEqual({
      telemetry: Option.none(),
      archive: Option.none(),
    });
  });

  test("clamps telemetry upper bound to now", () => {
    const from = NOW - HOUR_MS;
    const result = splitTimeWindow({ from, to: NOW + HOUR_MS, now: NOW });

    expect(result).toStrictEqual({
      telemetry: Option.some({ from, to: NOW }),
      archive: Option.none(),
    });
  });
});

describe("archiveDatePrefixes", () => {
  test("generates UTC YYYYMMDD prefixes for every overlapping day", () => {
    const from = utcMillis("2026-12-09T23:30:00Z");
    const to = utcMillis("2026-12-11T00:15:00Z");

    expect(archiveDatePrefixes({ from, to }, ["failures", "sample"])).toStrictEqual([
      "failures/20261209",
      "failures/20261210",
      "failures/20261211",
      "sample/20261209",
      "sample/20261210",
      "sample/20261211",
    ]);
  });

  test("normalizes whitespace, trailing slashes, and duplicates in prefixes", () => {
    const day = utcMillis("2026-01-05T10:00:00Z");

    expect(
      archiveDatePrefixes({ from: day, to: day }, [" failures/ ", "", "failures", "sample"]),
    ).toStrictEqual(["failures/20260105", "sample/20260105"]);
  });

  test("returns empty array when range is inverted", () => {
    expect(archiveDatePrefixes({ from: NOW, to: NOW - DAY_MS }, ["failures"])).toStrictEqual([]);
  });
});
