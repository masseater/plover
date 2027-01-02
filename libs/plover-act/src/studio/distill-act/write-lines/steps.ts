import { Array as Arr, Option, pipe } from "effect";

import {
  LOWEST_ALLOWED,
  MIDWAY,
  NO_ENTRIES,
  ONLY_ENTRY,
  PERCENT,
  PLACE_STEP,
  START_INDEX,
} from "#/arithmetic/index.ts";
import { lookIn, viewsOf } from "#/studio/distill-act/plan-act/index.ts";
import type { Camp, View } from "#/studio/distill-act/plan-act/index.ts";
import { NO, SHOWN, YES } from "#/take/index.ts";
import type { Take } from "#/take/index.ts";

import { rowOf, shareOf } from "./animate.ts";
import { rule, split, stamped, problem } from "./lines.ts";
import type { Draft, Line } from "./lines.ts";
import type { Subject } from "./subject.ts";

/** @hime5 plover.plover-act.steps.row */
type Row = readonly string[];

/** @hime5 plover.plover-act.steps.step */
interface Step {
  readonly place: number;
  readonly value: string;
}

/** @hime5 plover.plover-act.steps.near */
const NEAR = 2;

const stepsOf = (row: Row): readonly Step[] =>
  pipe(
    row,
    Arr.map((value, place) => ({ place, value })),
    Arr.filter(({ place, value }) => place === START_INDEX || row[place - PLACE_STEP] !== value),
  );

const isSame = (one: readonly Step[], other: readonly Step[]): boolean =>
  one.length === other.length &&
  pipe(
    Arr.zip(one, other),
    Arr.every(
      ([left, right]) => left.value === right.value && Math.abs(left.place - right.place) <= NEAR,
    ),
  );

const agreed = (rows: readonly Row[]): Option.Option<readonly Step[]> => {
  const all = pipe(rows, Arr.map(stepsOf));
  return pipe(
    Arr.head(all),
    Option.filter((first) =>
      pipe(
        all,
        Arr.every((steps) => isSame(first, steps)),
      ),
    ),
  );
};

const stepped = (prop: string, steps: readonly Step[], last: number): readonly Draft[] => {
  const stops = pipe(
    steps,
    Arr.map(({ place, value }) => ({
      place: shareOf(Math.max(place - MIDWAY, LOWEST_ALLOWED), last),
      value,
    })),
  );
  const ending = pipe(
    Option.toArray(Arr.last(steps)),
    Arr.map(({ value }) => ({ place: PERCENT, value })),
  );
  if (steps.length === ONLY_ENTRY) {
    return pipe(
      steps,
      Arr.map(({ value }) => rule({ [prop]: value })),
    );
  }
  return [{ kind: "track", prop, stops: [...stops, ...ending], stepped: true }];
};

const shownRow =
  (order: number, last: number) =>
  ({ shots }: Take): Row => {
    if (order < START_INDEX) {
      return Arr.makeBy(last + PLACE_STEP, () => YES);
    }
    return pipe(
      Arr.get(shots, order),
      Option.filter(({ seen }) => seen),
      Option.match({
        onNone: () => Arr.makeBy(last + PLACE_STEP, () => NO),
        onSome: ({ look, changes }) =>
          changes[SHOWN] ?? Arr.makeBy(last + PLACE_STEP, () => look[SHOWN] ?? YES),
      }),
    );
  };

const visibilityOf = (own: Row, above: Row): Row => {
  const inside = pipe(
    Arr.zip(own, above),
    Arr.every(([mine, parent]) => mine === NO || parent === YES),
  );
  return pipe(
    own,
    Arr.map((value) => {
      if (value === NO) {
        return "hidden";
      }
      if (inside) {
        return "inherit";
      }
      return "visible";
    }),
  );
};

/** @internal */
export const isShown = ({ plan, part }: Subject): boolean =>
  pipe(
    plan.takes,
    Arr.some((take) => shownRow(part, plan.last)(take).includes(YES)),
  );

const parentOf = ({ plan, part }: Subject): number =>
  pipe(
    Arr.get(plan.parts, part),
    Option.match({ onNone: () => -PLACE_STEP, onSome: ({ parent }) => parent }),
  );

/** @internal */
export const visibilityLines = (subject: Subject): readonly Line[] => {
  const { plan, part } = subject;
  const above = parentOf(subject);
  const own = shownRow(part, plan.last);
  const under = shownRow(above, plan.last);
  const same = pipe(
    plan.takes,
    Arr.every((take) => Arr.join(own(take), "") === Arr.join(under(take), "")),
  );
  if (same) {
    return [];
  }
  const written = (take: Take): Row => visibilityOf(own(take), under(take));
  const inCamp = ({ takes, test }: Camp): Option.Option<readonly Line[]> =>
    pipe(
      takes,
      Arr.map(written),
      agreed,
      Option.map((steps) =>
        pipe(
          stepped("visibility", steps, plan.last),
          Arr.map((draft) => stamped(draft, part, test)),
        ),
      ),
    );
  return Option.getOrElse(split(plan, inCamp), () => [
    problem(part, "It appears at a different time on different screen sizes"),
  ]);
};

/** @hime5 plover.plover-act.steps.unstacked */
const UNSTACKED = "auto";

const layersOf =
  (last: number) =>
  (view: View): Row => {
    if (lookIn(view, "position") === "static") {
      return [UNSTACKED];
    }
    return rowOf(view, "z-index", last);
  };

/** @internal */
export const layerLines = ({ plan, part }: Subject): readonly Line[] => {
  const inCamp = (camp: Camp): Option.Option<readonly Line[]> => {
    const rows = pipe(viewsOf(plan, camp, part), Arr.map(layersOf(plan.last)));
    if (rows.length === NO_ENTRIES) {
      return Option.some([]);
    }
    return pipe(
      agreed(rows),
      Option.map((steps) =>
        pipe(
          stepped("z-index", steps, plan.last),
          Arr.map((draft) => stamped(draft, part, camp.test)),
        ),
      ),
    );
  };
  const unused = pipe(
    viewsOf(plan, plan, part),
    Arr.flatMap(layersOf(plan.last)),
    Arr.every((value) => value === UNSTACKED),
  );
  if (unused) {
    return [];
  }
  return Option.getOrElse(split(plan, inCamp), () => [
    problem(part, "Its z-index changes at a different time on different screen sizes"),
  ]);
};
