import { DEFAULT_COMPATIBILITY_DATE } from "@alchemy.run/cloudflare-runtime/core/internal/constants";

export interface Compatibility {
  readonly date: string;
  readonly flags: readonly string[];
}

/** @stability experimental */
export const compatibility: Compatibility = {
  date: DEFAULT_COMPATIBILITY_DATE,
  flags: ["global_fetch_strictly_public"],
};

/** @internal */
export const toolingCompatibility: Compatibility = {
  date: compatibility.date,
  flags: [...compatibility.flags, "nodejs_compat"],
};
