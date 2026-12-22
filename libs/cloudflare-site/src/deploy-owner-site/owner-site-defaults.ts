/** @hime5 cloudflare-site.owner-site-defaults.owner-site-defaults */
const OWNER_SITE_DEFAULTS = {
  command: "vp build",
  outdir: "dist",
  assets: { htmlHandling: "auto-trailing-slash" },
  dev: { command: "vp dev" },
} as const;

export const ownerSiteDefaults = (): typeof OWNER_SITE_DEFAULTS => OWNER_SITE_DEFAULTS;
