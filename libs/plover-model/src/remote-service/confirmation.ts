import { Schema } from "effect";

/** @hime5 plover.confirmation.confirmed-text */
const CONFIRMED = "confirmed";

/**
 * @hime5 plover.confirmation.confirmation
 * @stability experimental
 */
export const Confirmation = Schema.String.check(Schema.isMaxLength(CONFIRMED.length)).pipe(
  Schema.brand("plover/Confirmation"),
);

/** @stability experimental */
export const confirmationSchema = (): typeof Confirmation => Confirmation;

/** @stability experimental */
export type Confirmed = typeof Confirmation.Type;

/** @internal */
export const confirmed: Confirmed = Confirmation.make(CONFIRMED);
