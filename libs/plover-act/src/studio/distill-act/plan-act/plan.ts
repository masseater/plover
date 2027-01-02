import { Array as Arr, Option, Record as Rec, pipe } from "effect";

import { NO_ENTRIES, ORIGIN, PERCENT, SINGLE_UNIT, at, numberIn } from "#/arithmetic/index.ts";
import type { Bases } from "#/studio/distill-act/fit-terms/index.ts";
import type { Palette } from "#/studio/distill-act/paints/index.ts";
import type { Box, Part, Shot, Take } from "#/take/index.ts";

/**
 * @hime5 plover.plover-act.plan.camp
 * @internal
 */
export interface Camp {
  readonly test: string;
  readonly takes: readonly Take[];
}

/**
 * @hime5 plover.plover-act.plan.view
 * @internal
 */
export interface View {
  readonly width: number;
  readonly height: number;
  readonly shot: Shot;
  readonly box: Box;
  readonly room: Readonly<{ width: number; height: number }>;
  readonly shots: readonly Shot[];
  readonly take: number;
}

/**
 * @hime5 plover.plover-act.plan.size
 * @internal
 */
export interface Size {
  readonly name: string;
  readonly values: readonly number[];
}

/**
 * @hime5 plover.plover-act.plan.plan
 * @internal
 */
export interface Plan {
  readonly parts: readonly Part[];
  readonly last: number;
  readonly takes: readonly Take[];
  readonly partitions: readonly (readonly Camp[])[];
  readonly palette: Palette;
  readonly fonts: Readonly<Record<string, string>>;
  readonly sizes: readonly Size[];
  readonly flows: ReadonlySet<number>;
}

/** @hime5 plover.plover-act.plan.everywhere */
const EVERYWHERE = "";

/** @hime5 plover.plover-act.plan.shapes */
const SHAPES = [
  { test: "(aspect-ratio >= 1)", fits: ({ width, height }: Take): boolean => width >= height },
  { test: "(aspect-ratio < 1)", fits: ({ width, height }: Take): boolean => width < height },
];

const both = (one: string, other: string): string => {
  if (one === EVERYWHERE || other === EVERYWHERE) {
    return `${one}${other}`;
  }
  return `${one} and ${other}`;
};

const byShape = ({ test, takes }: Camp): readonly Camp[] =>
  pipe(
    SHAPES,
    Arr.map((shape) => ({
      test: both(test, shape.test),
      takes: pipe(takes, Arr.filter(shape.fits)),
    })),
    Arr.filter((camp) => camp.takes.length > NO_ENTRIES),
  );

const signatureOf = ({ holds }: Take): string =>
  pipe(
    Rec.toEntries(holds),
    Arr.map(([condition, held]) => {
      if (held) {
        return `(${condition})`;
      }
      return `(not (${condition}))`;
    }),
    Arr.join(" and "),
  );

const byCondition = (takes: readonly Take[]): readonly Camp[] =>
  pipe(
    Arr.groupBy(takes, signatureOf),
    Rec.toEntries,
    Arr.map(([test, found]) => ({ test, takes: found })),
  );

const testsOf = (camps: readonly Camp[]): string =>
  pipe(
    camps,
    Arr.map(({ test }) => test),
    Arr.join("\n"),
  );

/** @internal */
export const partitionsOf = (takes: readonly Take[]): Plan["partitions"] => {
  const whole = { test: EVERYWHERE, takes };
  const written = byCondition(takes);
  return pipe(
    [[whole], byShape(whole), written, pipe(written, Arr.flatMap(byShape))],
    Arr.dedupeWith((one, other) => testsOf(one) === testsOf(other)),
  );
};

const lengthIn = ({ look }: Shot, name: string): number => numberIn(look[name] ?? "");

const roomOf = (
  shot: Shot,
): Option.Option<Readonly<Record<"width" | "height" | "left" | "top", number>>> =>
  pipe(
    Arr.head(shot.boxes),
    Option.map(({ width, height }) => {
      const left = lengthIn(shot, "border-left-width");
      const top = lengthIn(shot, "border-top-width");
      return {
        left,
        top,
        width: width - left - lengthIn(shot, "border-right-width"),
        height: height - top - lengthIn(shot, "border-bottom-width"),
      };
    }),
  );

const viewOf =
  (parts: readonly Part[], order: number, all: readonly Take[]) =>
  (own: Take): Option.Option<View> => {
    const { width, height, shots } = own;
    return Option.gen(function* view() {
      const shot = yield* pipe(
        Arr.get(shots, order),
        Option.filter(({ seen }) => seen),
      );
      const box = yield* Arr.head(shot.boxes);
      const parent = yield* Arr.get(parts, order);
      const room = pipe(
        Arr.get(shots, parent.parent),
        Option.flatMap(roomOf),
        Option.getOrElse(() => ({ width, height, left: 0, top: 0 })),
      );
      const placed = { ...box, inline: box.inline - room.left, block: box.block - room.top };
      return { width, height, shot, box: placed, room, shots, take: all.indexOf(own) };
    });
  };

/** @internal */
export const viewsOf = (
  { parts, takes: all }: Pick<Plan, "parts" | "takes">,
  { takes }: Pick<Camp, "takes">,
  order: number,
): readonly View[] => pipe(takes, Arr.map(viewOf(parts, order, all)), Arr.getSomes);

/** @internal */
export const lookIn = ({ shot }: View, name: string): string => shot.look[name] ?? "";

/** @internal */
export const sizeOfText = (view: View): number => numberIn(lookIn(view, "font-size"));

/** @internal */
export const column = <Seen>(
  views: readonly Seen[],
  read: (view: Seen) => number,
): readonly number[] => pipe(views, Arr.map(read));

/** @internal */
export const screenBases = (views: readonly Pick<View, "width" | "height">[]): Bases => ({
  px: column(views, () => SINGLE_UNIT),
  wide: column(views, ({ width }) => width / PERCENT),
  high: column(views, ({ height }) => height / PERCENT),
});

/** @internal */
export const sizeBases = (plan: Plan, views: readonly View[]): Bases =>
  pipe(
    plan.sizes,
    Arr.map(({ name, values }) => [name, column(views, ({ take }) => at(values, take))] as const),
    Arr.filter(([, values]) =>
      pipe(
        values,
        Arr.every((value) => value > ORIGIN),
      ),
    ),
    Rec.fromEntries,
  );
