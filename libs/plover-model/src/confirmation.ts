import { Schema } from "effect";

/**
 * @hime5 plover.confirmation.confirmation
 * @stability experimental
 */
export const Confirmation = Schema.String.pipe(Schema.brand("plover/Confirmation"));

/** @stability experimental */
export const confirmationSchema = (): typeof Confirmation => Confirmation;

/** @stability experimental */
export type Confirmed = typeof Confirmation.Type;

/** @internal */
export const confirmed: Confirmed = Confirmation.make("confirmed");
