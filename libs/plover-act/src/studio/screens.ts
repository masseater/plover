import { Array as Arr, Record as Rec, String as Str, pipe } from "effect";

import { NONE } from "#/arithmetic/index.ts";

/**
 * @hime5 plover.plover-act.studio.screens.size
 * @internal
 */
export type Size = readonly [width: number, height: number];

/** @internal */
export const sizeText = ([width, height]: Size): string => `${width}x${height}`;

const sizeIn = (written: string): Size => {
  const [width, height] = Str.split("x")(written);
  return [Number(width), Number(height)];
};

const sizesIn = (written: string): readonly Size[] =>
  pipe(Str.split(" ")(written), Arr.map(sizeIn));

/**
 * @hime5 plover.plover-act.studio.screens.learned
 * @internal
 */
export const LEARNED: readonly Size[] = sizesIn(
  "1280x800 1440x900 1024x768 1920x1080 1600x720 844x390 1100x1000 2200x1300 390x844 360x640 768x1024 430x932 600x700 820x1180 320x800 1000x1400",
);

/**
 * @hime5 plover.plover-act.studio.screens.spare
 * @internal
 */
export const SPARE: readonly Size[] = sizesIn(
  "412x780 340x700 480x900 520x1000 560x860 660x1040 700x1100 740x940 900x1200 960x1320 1080x1920 540x420 640x360 700x440 740x600 800x480 900x640 960x540 1120x700 1180x820 1200x1100 1360x640 1500x1000 1700x960 2000x900 2560x1440 1300x480 600x340",
);

/**
 * @hime5 plover.plover-act.studio.screens.unseen
 * @internal
 */
export const UNSEEN: readonly Size[] = sizesIn("1366x768 412x915");

/** @hime5 plover.plover-act.studio.screens.fewest */
const FEWEST = 5;

/**
 * @hime5 plover.plover-act.studio.screens.sighting
 * @internal
 */
export interface Sighting {
  readonly size: Size;
  readonly holds: Readonly<Record<string, boolean>>;
}

const signatureOf = ({ holds }: Sighting): string =>
  pipe(
    Rec.toEntries(holds),
    Arr.map(([condition, held]) => `${condition} ${held}`),
    Arr.join("\n"),
  );

/** @internal */
export const enoughSizes = (
  learned: readonly Sighting[],
  spare: readonly Sighting[],
): readonly Size[] => {
  const spares = Arr.groupBy(spare, signatureOf);
  const added = pipe(
    Rec.toEntries(Arr.groupBy([...learned, ...spare], signatureOf)),
    Arr.flatMap(([signature]) => {
      const known = pipe(
        learned,
        Arr.countBy((sighting) => signatureOf(sighting) === signature),
      );
      return pipe(spares[signature] ?? [], Arr.take(Math.max(FEWEST - known, NONE)));
    }),
  );
  return pipe(
    [...learned, ...added],
    Arr.map(({ size }) => size),
  );
};
