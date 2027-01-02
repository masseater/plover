import { Array as Arr, Effect, Order, pipe } from "effect";
import { Base64 } from "effect/encoding";

import {
  FULL_SHARE,
  LOWEST_ALLOWED,
  MIDWAY,
  NO_AMOUNT,
  ORIGIN,
  PERCENT,
  PLACE_STEP,
  SINGLE_UNIT,
  at,
  indices,
  largest,
} from "#/arithmetic/index.ts";

import type { WordsShown } from "./words.ts";

/** @hime5 plover.plover-act.replay.pixels.channels */
const CHANNELS = 4;

/** @hime5 plover.plover-act.replay.pixels.full */
const FULL = 255;

/** @hime5 plover.plover-act.replay.pixels.weights */
const WEIGHTS = { red: 0.2126, green: 0.7152, blue: 0.0722 };

/** @hime5 plover.plover-act.replay.pixels.gamma */
const GAMMA = { knee: 0.04045, slope: 12.92, lift: 0.055, power: 2.4 };

/** @hime5 plover.plover-act.replay.pixels.offsets */
const OFFSETS = { red: 0, green: 1, blue: 2 };

/** @hime5 plover.plover-act.replay.pixels.picture */
interface Picture {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

/** @hime5 plover.plover-act.replay.pixels.size */
type Size = Readonly<{ width: number; height: number }>;

const drawn = (image: ImageBitmap, { width, height }: Size): Picture => {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");
  if (context === null) {
    return { width, height, data: new Uint8ClampedArray() };
  }
  context.drawImage(image, ORIGIN, ORIGIN, width, height);
  return context.getImageData(ORIGIN, ORIGIN, width, height);
};

const bitmapOf = (png: string): Effect.Effect<ImageBitmap> =>
  Effect.fromResult(Base64.decode(png)).pipe(
    Effect.orDie,
    Effect.flatMap((bytes) =>
      Effect.promise(() => createImageBitmap(new Blob([Uint8Array.from(bytes)]))),
    ),
  );

const pictureOf = (png: string): Effect.Effect<Picture> =>
  bitmapOf(png).pipe(Effect.map((image) => drawn(image, image)));

const picturesOf = (one: string, other: string): Effect.Effect<readonly [Picture, Picture]> =>
  Effect.all([pictureOf(one), pictureOf(other)], { concurrency: "unbounded" });

const linear = (value: number): number => {
  const share = value / FULL;
  if (share <= GAMMA.knee) {
    return share / GAMMA.slope;
  }
  return ((share + GAMMA.lift) / (PLACE_STEP + GAMMA.lift)) ** GAMMA.power;
};

const levelAt = ({ data }: Picture, index: number): number => data[index] ?? NO_AMOUNT;

const lightAt = (picture: Picture, place: number): number =>
  WEIGHTS.red * linear(levelAt(picture, place + OFFSETS.red)) +
  WEIGHTS.green * linear(levelAt(picture, place + OFFSETS.green)) +
  WEIGHTS.blue * linear(levelAt(picture, place + OFFSETS.blue));

const apartAt = (one: Picture, other: Picture, index: number): number =>
  Math.abs(levelAt(one, index) - levelAt(other, index));

const farAt = (one: Picture, other: Picture, place: number): number =>
  Math.max(
    apartAt(one, other, place + OFFSETS.red),
    apartAt(one, other, place + OFFSETS.green),
    apartAt(one, other, place + OFFSETS.blue),
  );

/** @hime5 plover.plover-act.replay.pixels.contrast */
const CONTRAST = { flare: 0.05, inked: 6, fewest: 20, share: 0.35 };

const ratioAt = (one: Picture, other: Picture, place: number): number => {
  const [left, right] = [lightAt(one, place), lightAt(other, place)];
  return (Math.max(left, right) + CONTRAST.flare) / (Math.min(left, right) + CONTRAST.flare);
};

/** @hime5 plover.plover-act.replay.pixels.reach */
const REACH = 2;

/** @hime5 plover.plover-act.replay.pixels.stroke */
const STROKE: readonly number[] = Arr.range(-REACH, REACH);

const fullestNear =
  (ratios: ReadonlyMap<number, number>, width: number) =>
  (place: number): number =>
    largest(
      pipe(
        STROKE,
        Arr.flatMap((row) =>
          pipe(
            STROKE,
            Arr.map((column) => ratios.get(place + (row * width + column) * CHANNELS) ?? NO_AMOUNT),
          ),
        ),
      ),
    );

const placesIn = (
  { width, height }: Size,
  { left, top, right, bottom }: WordsShown,
): readonly number[] => {
  const from = Math.floor(Math.max(left, LOWEST_ALLOWED));
  const above = Math.floor(Math.max(top, LOWEST_ALLOWED));
  const wide = Math.ceil(Math.min(right, width)) - from;
  const high = Math.ceil(Math.min(bottom, height)) - above;
  const columns = indices(largest([wide]));
  const rows = indices(largest([high]));
  return pipe(
    rows,
    Arr.flatMap((row) =>
      pipe(
        columns,
        Arr.map((column) => ((row + above) * width + column + from) * CHANNELS),
      ),
    ),
  );
};

const contrastIn =
  (shown: Picture, hidden: Picture) =>
  (words: WordsShown): number => {
    const inked = pipe(
      placesIn(shown, words),
      Arr.filter((place) => farAt(shown, hidden, place) > CONTRAST.inked),
    );
    if (inked.length < CONTRAST.fewest) {
      return SINGLE_UNIT;
    }
    const ratios = new Map(
      pipe(
        inked,
        Arr.map((place) => [place, ratioAt(shown, hidden, place)] as const),
      ),
    );
    const full = pipe(
      inked,
      Arr.map(fullestNear(ratios, shown.width)),
      Arr.sortWith((ratio) => -ratio, Order.Number),
    );
    return at(full, Math.floor(full.length * CONTRAST.share));
  };

/** @internal */
export const contrasts = (
  shown: string,
  hidden: string,
  words: readonly WordsShown[],
): Effect.Effect<readonly number[]> =>
  picturesOf(shown, hidden).pipe(
    Effect.map(([one, other]) => pipe(words, Arr.map(contrastIn(one, other)))),
  );

/** @hime5 plover.plover-act.replay.pixels.grid */
const GRID = { width: 32, height: 20 };

/** @internal */
export const lights = (png: string): Effect.Effect<readonly number[]> =>
  bitmapOf(png).pipe(
    Effect.map((image) => {
      const picture = drawn(image, GRID);
      return pipe(
        indices(GRID.width * GRID.height),
        Arr.map((cell) => lightAt(picture, cell * CHANNELS)),
      );
    }),
  );

/** @hime5 plover.plover-act.replay.pixels.differing */
const DIFFERING = { channel: 40, run: 5 };

const runsOf = (marks: Uint8Array, step: number): Uint8Array => {
  const lengths = new Uint16Array(marks.length);
  const kept = new Uint8Array(marks.length);
  for (const [place, mark] of marks.entries()) {
    lengths[place] = mark * ((lengths[place - step] ?? NO_AMOUNT) + PLACE_STEP);
    kept[place] = Number((lengths[place] ?? NO_AMOUNT) >= DIFFERING.run);
  }
  return kept;
};

/**
 * @hime5 plover.plover-act.replay.pixels.gap
 * @internal
 */
export interface Gap {
  readonly percent: number;
  readonly left: number;
  readonly top: number;
}

/** @hime5 plover.plover-act.replay.pixels.no-gap */
const NO_GAP: Gap = { percent: NO_AMOUNT, left: NO_AMOUNT, top: NO_AMOUNT };

const gapIn = (left: Picture, right: Picture): Gap => {
  const marks = new Uint8Array(left.width * left.height);
  for (const place of marks.keys()) {
    marks[place] = Number(farAt(left, right, place * CHANNELS) > DIFFERING.channel);
  }
  if (!marks.includes(SINGLE_UNIT)) {
    return NO_GAP;
  }
  const core = runsOf(runsOf(marks, SINGLE_UNIT), left.width);
  const places = pipe(
    [...core.keys()],
    Arr.filter((place) => core[place] === FULL_SHARE),
  );
  const middle = at(places, Math.floor(places.length * MIDWAY));
  return {
    percent: (places.length / marks.length) * PERCENT,
    left: middle % left.width,
    top: Math.floor(middle / left.width),
  };
};

/** @internal */
export const difference = (one: string, other: string): Effect.Effect<Gap> =>
  picturesOf(one, other).pipe(Effect.map(([left, right]) => gapIn(left, right)));
