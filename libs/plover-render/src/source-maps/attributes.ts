/**
 * @hime5 plover.source-maps.exception-type
 * @internal
 */
export const EXCEPTION_TYPE = "exception.type";

export const exceptionType = (): typeof EXCEPTION_TYPE => EXCEPTION_TYPE;

/**
 * @hime5 plover.source-maps.exception-message
 * @internal
 */
export const EXCEPTION_MESSAGE = "exception.message";

export const exceptionMessage = (): typeof EXCEPTION_MESSAGE => EXCEPTION_MESSAGE;

/**
 * @hime5 plover.source-maps.exception-stacktrace
 * @internal
 */
export const EXCEPTION_STACKTRACE = "exception.stacktrace";

export const exceptionStacktrace = (): typeof EXCEPTION_STACKTRACE => EXCEPTION_STACKTRACE;

/**
 * @hime5 plover.source-maps.suppressed-count
 * @internal
 */
export const SUPPRESSED_COUNT = "plover.suppressed_count";

export const suppressedCount = (): typeof SUPPRESSED_COUNT => SUPPRESSED_COUNT;

/**
 * @hime5 plover.source-maps.fingerprint
 * @internal
 */
export const FINGERPRINT = "plover.fingerprint";

export const fingerprint = (): typeof FINGERPRINT => FINGERPRINT;

/**
 * @hime5 plover.source-maps.suppressed-body
 * @internal
 */
export const SUPPRESSED_BODY = "plover.suppressed";

export const suppressedBody = (): typeof SUPPRESSED_BODY => SUPPRESSED_BODY;

/**
 * @hime5 plover.source-maps.probe-sources
 * @internal
 */
export const PROBE_SOURCES = [
  "libs/plover-worker/src/serve-worker/probe.ts",
  "libs/plover-render/src/hydrate-page/probe.ts",
];

export const probeSources = (): typeof PROBE_SOURCES => PROBE_SOURCES;

/**
 * @hime5 plover.source-maps.probe-header
 * @internal
 */
export const PROBE_HEADER = "x-plover-probe";

export const probeHeader = (): typeof PROBE_HEADER => PROBE_HEADER;

/**
 * @hime5 plover.source-maps.probe-meta
 * @internal
 */
export const PROBE_META = "plover-probe";

export const probeMeta = (): typeof PROBE_META => PROBE_META;
