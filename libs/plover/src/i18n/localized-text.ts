import { Brand } from "effect";

/**
 * @hime5 plover.localized-text.localized-text
 * @stability experimental
 */
export type LocalizedText = string & Brand.Brand<"plover/LocalizedText">;

/**
 * @hime5 plover.localized-text.localized-text-of
 * @internal
 */
export const localizedText = Brand.nominal<LocalizedText>();
