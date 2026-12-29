import { Schema } from "effect";

/**
 * @hime5 dorvelin.behaviors.box
 * @stability experimental
 */
export const Box = Schema.Struct({
  x: Schema.Finite,
  y: Schema.Finite,
  width: Schema.Finite,
  height: Schema.Finite,
});

/** @stability experimental */
export const boxSchema = (): typeof Box => Box;

/** @stability experimental */
export type AnyBox = typeof Box.Type;
