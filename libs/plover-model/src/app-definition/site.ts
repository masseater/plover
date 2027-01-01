import type { Theme } from "@r_masseater/plover-theme/define-theme";

/**
 * @hime5 plover.app.site
 * @stability experimental
 */
export interface Site {
  readonly name: string;
}

/**
 * @hime5 plover.app.public
 * @stability experimental
 */
export interface Public {
  readonly origin: `https://${string}`;
  readonly image: `/${string}`;
  readonly indexed: boolean;
  readonly routes: readonly `/${string}`[];
  readonly redirects?: Readonly<Record<`/${string}`, `/${string}`>>;
  readonly gone?: readonly `/${string}`[];
}

/**
 * @hime5 plover.app.visibility
 * @stability experimental
 */
export type Visibility = "owner" | Public;

/**
 * @hime5 plover.app.site-config
 * @stability experimental
 */
export interface SiteConfig {
  readonly name: string;
  readonly theme: Theme;
  readonly visibility: Visibility;
}
