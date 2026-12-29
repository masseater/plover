import { LogLevel, Logger } from "effect";

/** @hime5 workers-otel.tail-sampling.after-flush.state */
export type FlushState = "open" | "deferred" | "dropped" | "written";

export const isFlushed = (state: FlushState): boolean => state === "dropped" || state === "written";

export const passOnAfterFlush = (
  readState: () => FlushState,
  buffered: Logger.Logger<unknown, void>,
  outer: ReadonlySet<Logger.Logger<unknown, unknown>>,
): Logger.Logger<unknown, void> =>
  Logger.make((entry) => {
    const state = readState();
    if (!isFlushed(state)) {
      buffered.log(entry);
      return;
    }
    if (state === "written" || LogLevel.isGreaterThanOrEqualTo(entry.logLevel, "Error")) {
      for (const logger of outer) {
        logger.log(entry);
      }
    }
  });
