import { Array as Arr, Option, Record as Rec, pipe } from "effect";

import { alike, rowOf } from "./animate.ts";
import { at } from "./arithmetic.ts";
import type { Key, Series } from "./keys.ts";
import { lengthsText } from "./lengths.ts";
import { across, rule } from "./lines.ts";
import type { Draft, Line } from "./lines.ts";
import { BOX_PAINTS, SHIPPED, TEXT_PAINTS, wordOf } from "./paint-names.ts";
import { colorOf, foreignIn, hexText, tokenFor } from "./paints.ts";
import type { Color } from "./paints.ts";
import { viewsOf } from "./plan.ts";
import type { View } from "./plan.ts";
import { changeProblems, foreignProblems, isEverywhere, lookOf } from "./subject.ts";
import type { Subject } from "./subject.ts";

const paintMade =
  (subject: Subject, name: string) =>
  (views: readonly View[]): Option.Option<readonly Draft[]> => {
    const written = pipe(views, Arr.map(lookOf(name)), Arr.map(wordOf(subject.plan, name)));
    return pipe(
      Option.all(written),
      Option.flatMap((texts) => lengthsText(views, texts)),
      Option.map((text) => [rule({ [SHIPPED[name] ?? name]: text })]),
    );
  };

const paintLine =
  (subject: Subject) =>
  ([name, rest]: readonly [string, string]): readonly Line[] => {
    const { plan, part } = subject;
    const moving = changeProblems(subject, [name]);
    if (isEverywhere(subject, name, rest)) {
      return moving;
    }
    const foreign = foreignProblems(subject, name);
    if (Arr.isReadonlyArrayNonEmpty(foreign)) {
      return foreign;
    }
    const what = `Its ${name} is explained by neither the theme nor the screen size`;
    return [...moving, ...across(plan, part)({ what, make: paintMade(subject, name) })];
  };

/** @hime5 plover.plover-act.paint-lines.shade */
const SHADE = 0.004;

/** @hime5 plover.plover-act.paint-lines.thinnest */
const THINNEST = 0.002;

const shadesOf = (text: string): readonly number[] => {
  const { light, green, blue, alpha } = colorOf(text);
  return [light * alpha, green * alpha, blue * alpha, alpha];
};

/** @hime5 plover.plover-act.paint-lines.channels */
const CHANNELS = { light: 0, green: 1, blue: 2, alpha: 3 } as const;

/** @hime5 plover.plover-act.paint-lines.channel-orders */
const CHANNEL_ORDERS: readonly number[] = Rec.values(CHANNELS);

const colorAt = ({ values }: Key): Color => {
  const alpha = at(values, CHANNELS.alpha) * SHADE;
  const share = SHADE / Math.max(alpha, THINNEST);
  return {
    light: at(values, CHANNELS.light) * share,
    green: at(values, CHANNELS.green) * share,
    blue: at(values, CHANNELS.blue) * share,
    alpha,
  };
};

const shadeRows =
  (name: string, last: number) =>
  (view: View): Series => {
    const shades = pipe(rowOf(view, name, last), Arr.map(shadesOf));
    return pipe(
      CHANNEL_ORDERS,
      Arr.map((channel) =>
        pipe(
          shades,
          Arr.map((shade) => at(shade, channel) / SHADE),
        ),
      ),
    );
  };

const strangers = ({ plan, part }: Subject, name: string): readonly string[] =>
  pipe(
    viewsOf(plan, plan, part),
    Arr.flatMap((view) => rowOf(view, name, plan.last)),
    Arr.dedupe,
    Arr.flatMap(foreignIn(plan.palette)),
    Arr.map(hexText),
    Arr.dedupe,
  );

const colorWhat = (subject: Subject, name: string): string =>
  pipe(
    Arr.head(strangers(subject, name)),
    Option.match({
      onNone: () => `Its ${name} differs between screens in a way no size explains`,
      onSome: (found) =>
        `Its ${name} uses ${found}, which is not a color of the theme. Write var(--ds-...) or color-mix(in oklab, ...) of two of them`,
    }),
  );

const colorLines = (subject: Subject, prop: string, rest: string): readonly Line[] => {
  const { plan, part } = subject;
  const { last, palette } = plan;
  const names = { prop, rest, what: colorWhat(subject, prop) };
  return across(
    plan,
    part,
  )(
    alike(names, last, {
      read: shadeRows(prop, last),
      write: (key) => tokenFor(palette)(colorAt(key)),
    }),
  );
};

/** @internal */
export const boxPaintLines = (subject: Subject): readonly Line[] => [
  ...pipe(Rec.toEntries(BOX_PAINTS), Arr.flatMap(paintLine(subject))),
  ...colorLines(subject, "background-color", "transparent"),
];

/** @internal */
export const textPaintLines = (subject: Subject): readonly Line[] => [
  ...colorLines(subject, "color", ""),
  ...pipe(Rec.toEntries(TEXT_PAINTS), Arr.flatMap(paintLine(subject))),
];
