import { Duration, Option, pipe } from "effect";

/**
 * @hime5 plover.limits.rate-limit
 * @stability experimental
 */
export interface RateLimit {
  readonly requests: number;
  readonly window: Duration.Input;
}

/**
 * @hime5 plover.limits.limits
 * @stability experimental
 */
export interface Limits {
  readonly timeout?: Duration.Input | undefined;
  readonly rateLimit?: RateLimit | undefined;
  readonly maxBodyBytes?: number | undefined;
  readonly maxQueries?: number | undefined;
}

/**
 * @hime5 plover.limits.stream-limits
 * @stability experimental
 */
export interface StreamLimits {
  readonly rateLimit?: RateLimit | undefined;
  readonly timeout?: never;
  readonly maxBodyBytes?: never;
  readonly maxQueries?: never;
}

/** @hime5 plover.limits.default-timeout-seconds */
const DEFAULT_TIMEOUT_SECONDS = 10;

/** @hime5 plover.limits.default-timeout */
const DEFAULT_TIMEOUT = Duration.seconds(DEFAULT_TIMEOUT_SECONDS);

/** @hime5 plover.limits.default-requests */
const DEFAULT_REQUESTS = 120;

/** @hime5 plover.limits.default-rate-limit */
const DEFAULT_RATE_LIMIT: RateLimit = { requests: DEFAULT_REQUESTS, window: "1 minute" };

/** @hime5 plover.limits.kibibyte */
const KIBIBYTE = 1024;

/** @hime5 plover.limits.default-body-kibibytes */
const DEFAULT_BODY_KIBIBYTES = 256;

/**
 * @hime5 plover.limits.default-max-body-bytes
 * @internal
 */
export const DEFAULT_MAX_BODY_BYTES = DEFAULT_BODY_KIBIBYTES * KIBIBYTE;

/** @hime5 plover.limits.longest-command-seconds */
const LONGEST_COMMAND_SECONDS = 30;

/**
 * @hime5 plover.limits.longest-command
 * @internal
 */
export const LONGEST_COMMAND = Duration.seconds(LONGEST_COMMAND_SECONDS);

/** @internal */
export const timeoutOf = (limits: Limits): Duration.Duration =>
  pipe(
    Option.fromUndefinedOr(limits.timeout),
    Option.map(Duration.fromInputUnsafe),
    Option.getOrElse(() => DEFAULT_TIMEOUT),
  );

/** @internal */
export const rateLimitOf = (limits: Limits): RateLimit =>
  Option.getOrElse(Option.fromUndefinedOr(limits.rateLimit), () => DEFAULT_RATE_LIMIT);

/** @internal */
export const maxBodyBytesOf = (limits: Limits): number =>
  Option.getOrElse(Option.fromUndefinedOr(limits.maxBodyBytes), () => DEFAULT_MAX_BODY_BYTES);

/** @hime5 plover.limits.default-max-queries */
const DEFAULT_MAX_QUERIES = 50;

/** @internal */
export const maxQueriesOf = (limits: Limits): number =>
  Option.getOrElse(Option.fromUndefinedOr(limits.maxQueries), () => DEFAULT_MAX_QUERIES);
