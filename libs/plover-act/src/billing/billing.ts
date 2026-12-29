import type { ActClock, ActStage } from "@r_masseater/plover-ui/act";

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
  readonly stage: ActStage;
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
