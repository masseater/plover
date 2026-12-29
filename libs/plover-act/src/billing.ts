import type { ActClock } from "@r_masseater/plover-ui/design-system/index.ts";

/**
 * @hime5 plover.plover-act.billing.telling
 * @internal
 */
export interface Telling {
  readonly locale: string;
  readonly markup: string;
}

/**
 * @hime5 plover.plover-act.billing.billing
 * @internal
 */
export interface Billing {
  readonly name: string;
  readonly clock: ActClock;
  readonly still: number;
  readonly tellings: readonly Telling[];
  readonly pseudo: string;
}

/**
 * @hime5 plover.plover-act.billing.playbill
 * @internal
 */
export interface Playbill {
  readonly billings: readonly Billing[];
  readonly strangers: readonly string[];
}

/**
 * @hime5 plover.plover-act.billing.call
 * @internal
 */
export interface Call {
  readonly name: string;
  readonly locale: string;
}

/**
 * @hime5 plover.plover-act.billing.any-locale
 * @internal
 */
export const ANY_LOCALE = "any";
