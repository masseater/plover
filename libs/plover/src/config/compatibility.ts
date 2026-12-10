import { DEFAULT_COMPATIBILITY_DATE } from "@alchemy.run/cloudflare-runtime/core/internal/constants";

/** @hime5 plover.config.compatibility.compatibility */
export interface Compatibility {
  readonly date: string;
  readonly flags: readonly string[];
}

/**
 * @hime5 plover.compatibility.compatibility
 * @stability experimental
 */
export const compatibility: Compatibility = {
  date: DEFAULT_COMPATIBILITY_DATE,
  flags: ["global_fetch_strictly_public"],
};

/**
 * @hime5 plover.compatibility.tooling-compatibility
 * @internal
 */
export const toolingCompatibility: Compatibility = {
  date: compatibility.date,
  flags: [...compatibility.flags, "nodejs_compat"],
};
