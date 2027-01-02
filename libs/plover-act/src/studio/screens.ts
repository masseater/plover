import type { ActStage, SizeRange } from "@r_masseater/plover-ui/act";
import { Array as Arr, Predicate, Record as Rec, String as Str, pipe } from "effect";

import {
  LOWEST_ALLOWED,
  MIDWAY,
  NO_AMOUNT,
  PLACE_STEP,
  SINGLE_UNIT,
  indices,
} from "#/arithmetic/index.ts";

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

/** @hime5 plover.plover-act.studio.screens.learned */
const LEARNED: readonly Size[] = sizesIn(
  "1280x800 1440x900 1024x768 1920x1080 1600x720 844x390 1100x1000 2200x1300 390x844 360x640 768x1024 430x932 600x700 820x1180 320x800 1000x1400",
);

/** @hime5 plover.plover-act.studio.screens.spare */
const SPARE: readonly Size[] = sizesIn(
  "412x780 340x700 480x900 520x1000 560x860 660x1040 700x1100 740x940 900x1200 960x1320 1080x1920 540x420 640x360 700x440 740x600 800x480 900x640 960x540 1120x700 1180x820 1200x1100 1360x640 1500x1000 1700x960 2000x900 2560x1440 1300x480 600x340",
);

/** @hime5 plover.plover-act.studio.screens.unseen */
const UNSEEN: readonly Size[] = sizesIn("1366x768 412x915");

/** @hime5 plover.plover-act.studio.screens.read */
const READ: readonly Size[] = sizesIn("1280x800 390x844");

/** @hime5 plover.plover-act.studio.screens.watched */
const WATCHED: Size = sizeIn("640x400");

/**
 * @hime5 plover.plover-act.studio.screens.house
 * @internal
 */
export interface House {
  readonly learned: readonly Size[];
  readonly spare: readonly Size[];
  readonly unseen: readonly Size[];
  readonly read: readonly Size[];
  readonly watched: Size;
}

/** @hime5 plover.plover-act.studio.screens.spot */
type Spot = readonly [across: number, down: number];

/** @hime5 plover.plover-act.studio.screens.spread */
const SPREAD = {
  stretch: 1.5,
  line: { learned: 8, spare: 32 },
  side: { learned: 3, spare: 6 },
};

/** @hime5 plover.plover-act.studio.screens.between */
const BETWEEN: readonly Spot[] = pipe(Str.split(" ")("0.4x0.6 0.85x0.2"), Arr.map(sizeIn));

/** @hime5 plover.plover-act.studio.screens.middle */
const MIDDLE: Spot = [MIDWAY, MIDWAY];

/** @hime5 plover.plover-act.studio.screens.corners */
const CORNERS: readonly Spot[] = [
  [SINGLE_UNIT, SINGLE_UNIT],
  [NO_AMOUNT, NO_AMOUNT],
];

const along = ({ least, most }: SizeRange, share: number): number =>
  Math.round(least + (Math.max(most, least * SPREAD.stretch) - least) * share);

const sharesOf = (steps: number): readonly number[] =>
  pipe(
    indices(steps + PLACE_STEP),
    Arr.map((step) => step / steps),
  );

const houseOf = (
  sizeAt: (spot: Spot) => Size,
  spotsIn: Readonly<Record<"learned" | "spare", readonly Spot[]>>,
): House => ({
  learned: pipe(spotsIn.learned, Arr.map(sizeAt)),
  spare: pipe(spotsIn.spare, Arr.map(sizeAt)),
  unseen: pipe(BETWEEN, Arr.map(sizeAt)),
  read: pipe(CORNERS, Arr.map(sizeAt)),
  watched: sizeAt(MIDDLE),
});

const lineOf = (steps: number): readonly Spot[] =>
  pipe(
    sharesOf(steps),
    Arr.map((share) => [share, share]),
  );

const gridOf = (steps: number): readonly Spot[] => Arr.cartesian(sharesOf(steps), sharesOf(steps));

/** @internal */
export const houseFor = (stage: ActStage): House => {
  if (Predicate.isString(stage)) {
    return { learned: LEARNED, spare: SPARE, unseen: UNSEEN, read: READ, watched: WATCHED };
  }
  const { width } = stage;
  if ("ratio" in stage) {
    const { ratio } = stage;
    const { learned, spare } = SPREAD.line;
    return houseOf(
      ([across]) => {
        const wide = along(width, across);
        return [wide, Math.max(Math.round(wide / ratio), SINGLE_UNIT)];
      },
      { learned: lineOf(learned), spare: lineOf(spare) },
    );
  }
  const { height } = stage;
  const { learned, spare } = SPREAD.side;
  return houseOf(([across, down]) => [along(width, across), along(height, down)], {
    learned: gridOf(learned),
    spare: gridOf(spare),
  });
};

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
      return pipe(spares[signature] ?? [], Arr.take(Math.max(FEWEST - known, LOWEST_ALLOWED)));
    }),
  );
  return pipe(
    [...learned, ...added],
    Arr.map(({ size }) => size),
  );
};
