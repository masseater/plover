import { Array as Arr, Option, Predicate, String as Str, pipe } from "effect";
import type { FileDropProps, FileDropRejectReason } from "effect/ui/kit";

import { ONLY_ENTRY } from "#/numbers.ts";

/**
 * @hime5 dorvelin.file-drop.turned
 * @internal
 */
export interface Turned {
  readonly files: readonly File[];
  readonly reason: FileDropRejectReason;
}

/**
 * @hime5 dorvelin.file-drop.checked
 * @internal
 */
export interface Checked {
  readonly taken: readonly File[];
  readonly turned: readonly Turned[];
}

const fitsType = ({ name, type }: File, accept: readonly string[]): boolean =>
  pipe(
    accept,
    Arr.map(Str.toLowerCase),
    Arr.some((token) => {
      if (pipe(token, Str.startsWith("."))) {
        return pipe(name, Str.toLowerCase, Str.endsWith(token));
      }
      if (pipe(token, Str.endsWith("/*"))) {
        const family = pipe(token, Str.replace("*", ""));
        return token === "*/*" || pipe(type, Str.startsWith(family));
      }
      return type === token;
    }),
  );

const turnedAway = (reason: Turned["reason"], files: readonly File[]): readonly Turned[] =>
  pipe(
    [{ reason, files }],
    Arr.filter((turned) => Arr.isReadonlyArrayNonEmpty(turned.files)),
  );

/** @internal */
export const checkedFiles = (
  files: readonly File[],
  { accept, maxSize, multiple = false }: FileDropProps,
): Checked => {
  const isTyped = (file: File): boolean => Predicate.isUndefined(accept) || fitsType(file, accept);
  const most = pipe(
    Option.fromUndefinedOr(maxSize),
    Option.map(Number),
    Option.getOrElse(() => Number.POSITIVE_INFINITY),
  );
  const typed = pipe(files, Arr.filter(isTyped));
  const odd = pipe(files, Arr.filter(Predicate.not(isTyped)));
  const large = pipe(
    typed,
    Arr.filter(({ size }) => size > most),
  );
  const sized = pipe(
    typed,
    Arr.filter(({ size }) => size <= most),
  );
  const turned = [...turnedAway("invalid-type", odd), ...turnedAway("file-too-large", large)];
  if (!multiple && Arr.length(sized) > ONLY_ENTRY) {
    return { taken: [], turned: [...turned, ...turnedAway("too-many-files", sized)] };
  }
  return { taken: sized, turned };
};
