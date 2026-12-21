/** @hime5 cloudflare-site.owner-site-defaults.owner-site-defaults */
export const ownerSiteDefaults = {
  command: "vp build",
  outdir: "dist",
  assets: { htmlHandling: "auto-trailing-slash" },
  dev: { command: "vp dev" },
} as const;
