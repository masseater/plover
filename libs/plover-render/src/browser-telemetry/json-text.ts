import { Option, Schema } from "effect";

/**
 * @internal
 */
export const encodedJson = Schema.encodeOption(Schema.fromJsonString(Schema.Unknown));

/** @internal */
export const jsonText = (value: unknown): string => Option.getOrThrow(encodedJson(value));
