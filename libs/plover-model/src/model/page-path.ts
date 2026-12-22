import { String as Str } from "effect";

/** @internal */
export const pagePath =
  <Base extends string>(base: Base) =>
  (path: string): `${Base}${string}` =>
    `${base}${Str.slice("/".length)(path)}`;
