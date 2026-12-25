import type { Buffer } from "node:buffer";
import { buffer } from "node:stream/consumers";

import { Array as Arr, Effect, HashSet, Option, Record as Rec, Schema, pipe } from "effect";
import { create } from "fontkitten";
import type { Font } from "fontkitten";
import subsetFont from "subset-font";

import type { FontSettings } from "./font-settings.ts";

/** @hime5 plover.font-subset.optional-axes */
const OPTIONAL_AXES = ["wdth", "slnt"] as const;

/** @hime5 plover.font-subset.normal-stretch */
const NORMAL_STRETCH = "normal";

const taggedError = Schema.TaggedError;

/** @internal */
export class SubsetFailed extends taggedError<SubsetFailed, { readonly brand: unique symbol }>()(
  "SubsetFailed",
  { message: Schema.String },
  { identifier: "SubsetFailed" },
) {}

/** @internal */
export const fontOf = (bytes: Uint8Array): Effect.Effect<Buffer> =>
  Effect.promise(() => buffer(new Blob([Uint8Array.from(bytes)]).stream()));

/** @internal */
export const openedFont = (font: Readonly<Buffer>): Option.Option<Font> => {
  const opened = create(font);
  if (opened.isCollection) {
    return Option.none();
  }
  return Option.some(opened);
};

/** @internal */
export const charactersIn = (font: Readonly<Buffer>): HashSet.HashSet<number> =>
  Option.match(openedFont(font), {
    onNone: () => HashSet.empty(),
    onSome: ({ characterSet }) => HashSet.fromIterable(characterSet),
  });

const axisOf = (
  font: Readonly<Buffer>,
  tag: string,
): Option.Option<Readonly<{ min: number; default: number; max: number }>> =>
  pipe(
    openedFont(font),
    Option.flatMap(({ variationAxes }) => Option.fromUndefinedOr(variationAxes[tag])),
  );

const pinnedAxes = (
  font: Readonly<Buffer>,
  used: readonly string[],
): Readonly<Record<string, number>> =>
  pipe(
    Arr.difference(OPTIONAL_AXES, used),
    Arr.flatMap((tag) =>
      pipe(
        axisOf(font, tag),
        Option.map((axis) => [tag, axis.default] as const),
        Option.toArray,
      ),
    ),
    Rec.fromEntries,
  );

/** @internal */
export const stretchOf = (font: Readonly<Buffer>): string =>
  Option.match(axisOf(font, "wdth"), {
    onNone: () => NORMAL_STRETCH,
    onSome: ({ min, max }) => `${min.toString()}% ${max.toString()}%`,
  });

/** @internal */
export const subsetOf = (
  font: Readonly<Buffer>,
  characters: HashSet.HashSet<number>,
  { features, axes }: FontSettings,
): Effect.Effect<Buffer, SubsetFailed> => {
  const options = {
    targetFormat: "woff2",
    noHinting: true,
    keepFeatures: [...features],
    variationAxes: pinnedAxes(font, axes),
  } as const;
  return Effect.tryPromise({
    try: () => subsetFont(font, String.fromCodePoint(...characters), options),
    catch: (cause) => SubsetFailed.make({ message: String(cause) }),
  });
};
