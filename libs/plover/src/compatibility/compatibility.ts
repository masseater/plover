import { DEFAULT_COMPATIBILITY_DATE } from "@alchemy.run/cloudflare-runtime/core/internal/constants";

/** @hime5 plover.compatibility.compatibility */
const COMPATIBILITY: Readonly<{ date: string; flags: readonly string[] }> = {
  date: DEFAULT_COMPATIBILITY_DATE,
  flags: ["global_fetch_strictly_public"],
};

/** @stability experimental */
export const compatibility = (): typeof COMPATIBILITY => COMPATIBILITY;

/**
 * @hime5 plover.compatibility.tooling-compatibility
 * @internal
 */
export const toolingCompatibility: typeof COMPATIBILITY = {
  date: COMPATIBILITY.date,
  flags: [...COMPATIBILITY.flags, "nodejs_compat"],
};
