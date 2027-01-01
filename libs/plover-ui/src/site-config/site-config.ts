import type { SiteConfig } from "@r_masseater/plover-model/app-definition";
import { defaultTheme } from "@r_masseater/plover-theme/define-theme";

/**
 * @hime5 plover.site-config.site-config
 * @internal
 */
export const siteConfig: SiteConfig = {
  name: "plover",
  theme: defaultTheme(),
  visibility: "owner",
};
