import { Array as Arr, Option, String as Str, pipe } from "effect";

/** @hime5 plover.page-path.origin */
const ORIGIN = "http://plover.invalid";

const decodedSegment = (segment: string): Option.Option<string> =>
  pipe(
    Option.liftThrowable(decodeURIComponent)(segment),
    Option.filter((decoded) => !Str.includes("/")(decoded)),
  );

const eachSegment = (path: string, written: (segment: string) => string): string =>
  pipe(Str.split("/")(path), Arr.map(written), Arr.join("/"));

/** @internal */
export const decodedPath = (path: string): string =>
  eachSegment(path, (segment) =>
    pipe(
      decodedSegment(segment),
      Option.getOrElse(() => segment),
    ),
  );

/** @internal */
export const encodedPath = (path: string): string =>
  eachSegment(new URL(path, ORIGIN).pathname, (segment) =>
    pipe(
      decodedSegment(segment),
      Option.map(encodeURIComponent),
      Option.getOrElse(() => segment),
    ),
  );

/** @internal */
export const pagePath =
  <Base extends string>(base: Base) =>
  (path: string): `${Base}${string}` =>
    `${base}${Str.slice("/".length)(path)}`;
