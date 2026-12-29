export { LimitExceeded, isInternalLimit } from "./limit-errors.ts";
export {
  DEFAULT_MAX_BODY_BYTES,
  LONGEST_COMMAND,
  maxBodyBytesOf,
  maxQueriesOf,
  rateLimitOf,
  timeoutOf,
} from "./limits.ts";
export type { Limits } from "./limits.ts";
