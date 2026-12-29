/** @hime5 cloudflare-site.owner-site-defaults.owner-site */
type OwnerSite = Readonly<{
  command: string;
  outdir: string;
  assets: Readonly<{ htmlHandling: "auto-trailing-slash" }>;
  dev: Readonly<{ command: string }>;
}>;

/** @hime5 cloudflare-site.owner-site-defaults.owner-site-defaults */
const OWNER_SITE_DEFAULTS: OwnerSite = {
  command: "vp build",
  outdir: "dist",
  assets: { htmlHandling: "auto-trailing-slash" },
  dev: { command: "vp dev" },
};

export const ownerSiteDefaults = (): OwnerSite => OWNER_SITE_DEFAULTS;
