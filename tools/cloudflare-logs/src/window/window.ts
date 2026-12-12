import { Array as Arr, DateTime, Option, String as Str, pipe } from "effect";

/** @hime5 cloudflare-logs.window.day-ms */
const DAY_MS = 86_400_000;

/** @hime5 cloudflare-logs.window.retention-days */
const RETENTION_DAYS = 7;

/** @hime5 cloudflare-logs.window.two-digits */
const TWO_DIGITS = 2;

/** @hime5 cloudflare-logs.window.one-day */
const ONE_DAY = 1;

/** @hime5 cloudflare-logs.window.zero */
const ZERO = 0;

/** @hime5 cloudflare-logs.window.telemetry-retention-ms */
export const TELEMETRY_RETENTION_MS = RETENTION_DAYS * DAY_MS;

/** @hime5 cloudflare-logs.window.time-range */
export interface TimeRange {
  readonly from: number;
  readonly to: number;
}

/** @hime5 cloudflare-logs.window.time-window-input */
export interface TimeWindowInput {
  readonly from: number;
  readonly to: number;
  readonly now: number;
  readonly retentionMs?: number;
  readonly includeArchiveForRecent?: boolean;
}

/** @hime5 cloudflare-logs.window.time-window-split */
export interface TimeWindowSplit {
  readonly telemetry: Option.Option<TimeRange>;
  readonly archive: Option.Option<TimeRange>;
}

const telemetryRange = (from: number, to: number): Option.Option<TimeRange> => {
  if (from <= to) {
    return Option.some({ from, to });
  }
  return Option.none();
};

const archiveRange = (
  range: TimeRange,
  retentionStart: number,
  includeArchiveForRecent: boolean,
): Option.Option<TimeRange> => {
  if (includeArchiveForRecent) {
    return Option.some(range);
  }
  if (range.from < retentionStart) {
    return Option.some({ from: range.from, to: Math.min(range.to, retentionStart) });
  }
  return Option.none();
};

export const splitTimeWindow = ({
  from,
  to,
  now,
  retentionMs = TELEMETRY_RETENTION_MS,
  includeArchiveForRecent = false,
}: TimeWindowInput): TimeWindowSplit => {
  if (from > to) {
    return { telemetry: Option.none(), archive: Option.none() };
  }
  const retentionStart = now - retentionMs;
  return {
    telemetry: telemetryRange(Math.max(from, retentionStart), Math.min(to, now)),
    archive: archiveRange({ from, to }, retentionStart, includeArchiveForRecent),
  };
};

const padTwo = (value: number): string => Str.padStart(TWO_DIGITS, "0")(String(value));

const formatUtcDate = (epochMs: number): string => {
  const parts = DateTime.toPartsUtc(DateTime.makeUnsafe(epochMs));
  return `${String(parts.year)}${padTwo(parts.month)}${padTwo(parts.day)}`;
};

const normalizePrefix = (prefix: string): Option.Option<string> => {
  const trimmed = Str.trim(prefix);
  if (Str.endsWith("/")(trimmed)) {
    const withoutTrailing = Str.slice(ZERO, -ONE_DAY)(trimmed);
    return Option.liftPredicate(withoutTrailing, Str.isNonEmpty);
  }
  return Option.liftPredicate(trimmed, Str.isNonEmpty);
};

const utcDaysInRange = (range: TimeRange): readonly string[] => {
  if (range.from > range.to) {
    return Arr.empty();
  }
  const startDay = Math.floor(range.from / DAY_MS) * DAY_MS;
  const endDay = Math.floor(range.to / DAY_MS) * DAY_MS;
  const dayCount = Math.floor((endDay - startDay) / DAY_MS) + ONE_DAY;
  return Arr.makeBy(dayCount, (index) => formatUtcDate(startDay + index * DAY_MS));
};

export const archiveDatePrefixes = (
  range: TimeRange,
  prefixes: readonly string[],
): readonly string[] => {
  const dates = utcDaysInRange(range);
  if (Arr.isReadonlyArrayEmpty(dates)) {
    return Arr.empty();
  }
  return pipe(
    prefixes,
    Arr.flatMap((prefix) => Arr.fromOption(normalizePrefix(prefix))),
    Arr.dedupe,
    Arr.flatMap((prefix) =>
      pipe(
        dates,
        Arr.map((date) => `${prefix}/${date}`),
      ),
    ),
  );
};
