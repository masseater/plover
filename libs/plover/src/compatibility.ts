import { DEFAULT_COMPATIBILITY_DATE } from "@alchemy.run/cloudflare-runtime/core/internal/constants";

/** @hime5 plover.config.compatibility.compatibility */
export interface Compatibility {
  readonly date: string;
  readonly flags: readonly string[];
}

/** @hime5 plover.compatibility.compatibility */
const COMPATIBILITY: Compatibility = {
  date: DEFAULT_COMPATIBILITY_DATE,
  flags: ["global_fetch_strictly_public"],
};

/** @stability experimental */
export const compatibility = (): typeof COMPATIBILITY => COMPATIBILITY;

/**
 * @hime5 plover.compatibility.tooling-compatibility
 * @internal
 */
export const toolingCompatibility: Compatibility = {
  date: COMPATIBILITY.date,
  flags: [...COMPATIBILITY.flags, "nodejs_compat"],
};
