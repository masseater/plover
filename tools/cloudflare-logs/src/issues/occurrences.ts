import {
  exceptionMessage,
  exceptionStacktrace,
  exceptionType,
  fingerprint,
  noType,
  suppressedCount,
  fingerprintOf,
} from "@r_masseater/plover/sourcemaps";
import { Array as Arr, Option, Predicate, pipe } from "effect";

import { matches, numberAt, stringAt, valueAt } from "./event.ts";
import type { FlatEvent } from "./event.ts";
import { BRANCHES, KEYS } from "./keys.ts";
import type { Branch } from "./keys.ts";

/** @hime5 cloudflare-logs.occurrences.exception-type */
const EXCEPTION_TYPE = exceptionType();

/** @hime5 cloudflare-logs.occurrences.exception-message */
const EXCEPTION_MESSAGE = exceptionMessage();

/** @hime5 cloudflare-logs.occurrences.exception-stacktrace */
const EXCEPTION_STACKTRACE = exceptionStacktrace();

/** @hime5 cloudflare-logs.issues.occurrences.no-exception */
export const NO_EXCEPTION = "(no exception)";

/** @hime5 cloudflare-logs.issues.occurrences.error-levels */
const ERROR_LEVELS: readonly string[] = ["Error", "Fatal"];

/** @hime5 cloudflare-logs.issues.occurrences.repeated */
const REPEATED = "exception.repeated";

/** @hime5 cloudflare-logs.issues.occurrences.side */
export type Side = "browser" | "worker";

/** @hime5 cloudflare-logs.issues.occurrences.occurrence */
export interface Occurrence {
  readonly id: string;
  readonly eventId: string;
  readonly time: number;
  readonly scriptName: string;
  readonly versionId: Option.Option<string>;
  readonly side: Side;
  readonly type: string;
  readonly message: string;
  readonly stacktrace: string;
  readonly fingerprint: Option.Option<string>;
}

/** @hime5 cloudflare-logs.issues.occurrences.suppressed */
export interface Suppressed {
  readonly scriptName: string;
  readonly fingerprint: string;
  readonly count: number;
}

/** @hime5 cloudflare-logs.issues.occurrences.read-event */
export interface ReadEvent {
  readonly id: string;
  readonly time: number;
  readonly flat: FlatEvent;
  readonly source: unknown;
}

const textOr = (value: Option.Option<string>, fallback: string): string =>
  Option.getOrElse(value, () => fallback);

export const scriptOf = (event: ReadEvent): string =>
  pipe(
    stringAt(event.flat, KEYS.scriptName),
    Option.orElse(() => stringAt(event.source, "worker.script_name")),
    Option.orElse(() => stringAt(event.flat, KEYS.service)),
    Option.getOrElse(() => ""),
  );

const versionOf = (event: ReadEvent): Option.Option<string> =>
  pipe(
    Option.filter(Option.fromNullishOr(event.flat[KEYS.version]), Predicate.isString),
    Option.orElse(() => stringAt(event.source, "worker.script_version.id")),
  );

type Base = Pick<Occurrence, "eventId" | "time" | "scriptName" | "versionId" | "side">;

const base = (event: ReadEvent, side: Side): Base => ({
  eventId: event.id,
  time: event.time,
  scriptName: scriptOf(event),
  versionId: versionOf(event),
  side,
});

const browserOccurrence = (event: ReadEvent): Occurrence => {
  const attributes = valueAt(event.source, KEYS.attributes);
  const at = (key: string): Option.Option<string> =>
    attributes.pipe(Option.flatMap((found) => stringAt(found, key)));
  const type = at(EXCEPTION_TYPE);
  const message = textOr(
    Option.orElse(at(EXCEPTION_MESSAGE), () => stringAt(event.source, KEYS.body)),
    "",
  );
  const stacktrace = Option.getOrUndefined(at(EXCEPTION_STACKTRACE));
  return {
    ...base(event, "browser"),
    id: event.id,
    type: textOr(type, noType()),
    message,
    stacktrace: stacktrace ?? "",
    fingerprint: Option.some(
      fingerprintOf({ type: Option.getOrUndefined(type), message, stacktrace }),
    ),
  };
};

const exceptionOccurrence = (event: ReadEvent): Occurrence => ({
  ...base(event, "worker"),
  id: event.id,
  type: textOr(stringAt(event.source, "error.name"), NO_EXCEPTION),
  message: textOr(
    Option.orElse(stringAt(event.source, "error.message"), () =>
      stringAt(event.flat, "$metadata.error"),
    ),
    "",
  ),
  stacktrace: textOr(stringAt(event.source, "error.stack"), ""),
  fingerprint: Option.none(),
});

const runnerOccurrence = (event: ReadEvent): Occurrence => {
  const annotations = valueAt(event.source, "annotations");
  const at = (key: string): Option.Option<string> =>
    annotations.pipe(Option.flatMap((found) => stringAt(found, key)));
  return {
    ...base(event, "worker"),
    id: event.id,
    type: textOr(at(EXCEPTION_TYPE), NO_EXCEPTION),
    message: textOr(
      Option.orElse(at(EXCEPTION_MESSAGE), () => stringAt(event.source, "message")),
      "",
    ),
    stacktrace: textOr(at(EXCEPTION_STACKTRACE), ""),
    fingerprint: Option.none(),
  };
};

const isErrorLog = (log: unknown): boolean =>
  Option.exists(stringAt(log, "level"), (level) => Arr.contains(ERROR_LEVELS, level)) &&
  !Option.exists(valueAt(log, REPEATED), (repeated) => repeated === true);

const logsOf = (event: ReadEvent): readonly unknown[] => {
  const found = Option.getOrUndefined(valueAt(event.source, KEYS.logs));
  if (Arr.isArray(found)) {
    return found;
  }
  return [];
};

/** @hime5 cloudflare-logs.issues.occurrences.indexed-log */
interface IndexedLog {
  readonly log: unknown;
  readonly index: number;
}

const logOccurrence =
  (event: ReadEvent) =>
  ({ log, index }: IndexedLog): Occurrence => ({
    ...base(event, "worker"),
    id: `${event.id}#${String(index)}`,
    type: textOr(stringAt(log, EXCEPTION_TYPE), NO_EXCEPTION),
    message: textOr(
      Option.orElse(stringAt(log, EXCEPTION_MESSAGE), () => stringAt(log, "message")),
      "",
    ),
    stacktrace: textOr(stringAt(log, EXCEPTION_STACKTRACE), ""),
    fingerprint: Option.none(),
  });

const bareOccurrence = (event: ReadEvent): Occurrence => {
  const route = textOr(stringAt(event.source, KEYS.route), "");
  const status = numberAt(event.source, KEYS.statusCode).pipe(
    Option.map(String),
    Option.getOrElse(() => ""),
  );
  return {
    ...base(event, "worker"),
    id: event.id,
    type: NO_EXCEPTION,
    message: `${route} ${status}`,
    stacktrace: "",
    fingerprint: Option.none(),
  };
};

const wideOccurrences = (event: ReadEvent): readonly Occurrence[] => {
  const failed = pipe(
    logsOf(event),
    Arr.map((log: unknown, index): IndexedLog => ({ log, index })),
    Arr.filter(({ log }: IndexedLog) => isErrorLog(log)),
  );
  if (!Arr.isReadonlyArrayNonEmpty(failed)) {
    return [bareOccurrence(event)];
  }
  return pipe(failed, Arr.map(logOccurrence(event)));
};

/** @hime5 cloudflare-logs.issues.occurrences.readers */
const READERS: readonly (readonly [Branch, (event: ReadEvent) => readonly Occurrence[]])[] = [
  ["suppressed", (): readonly Occurrence[] => []],
  ["wide", wideOccurrences],
  ["exception", (event): readonly Occurrence[] => [exceptionOccurrence(event)]],
  ["runner", (event): readonly Occurrence[] => [runnerOccurrence(event)]],
  ["browser", (event): readonly Occurrence[] => [browserOccurrence(event)]],
];

export const occurrencesOf = (event: ReadEvent): readonly Occurrence[] =>
  pipe(
    READERS,
    Arr.findFirst(([branch]) => matches(BRANCHES[branch], event.flat)),
    Option.match({ onNone: () => [], onSome: ([, read]) => read(event) }),
  );

export const suppressedOf = (event: ReadEvent): Option.Option<Suppressed> => {
  if (!matches(BRANCHES.suppressed, event.flat)) {
    return Option.none();
  }
  const attributes = valueAt(event.source, KEYS.attributes);
  return Option.all({
    scriptName: Option.some(scriptOf(event)),
    fingerprint: attributes.pipe(Option.flatMap((found) => stringAt(found, fingerprint()))),
    count: attributes.pipe(Option.flatMap((found) => numberAt(found, suppressedCount()))),
  });
};
