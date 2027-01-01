import { Option, Schema } from "effect";

/**
 * @hime5 plover.json-text.encoded-json
 * @internal
 */
export const encodedJson = Schema.encodeOption(Schema.fromJsonString(Schema.Unknown));

/** @internal */
export const jsonText = (value: unknown): string => Option.getOrThrow(encodedJson(value));
