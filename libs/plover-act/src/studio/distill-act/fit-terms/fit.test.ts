import { Array as Arr, Number as Num, Option, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { PERCENT, SINGLE_UNIT } from "#/arithmetic/index.ts";

import { fit } from "./fit.ts";
import type { Bases } from "./terms.ts";

/** @hime5 plover.plover-act.fit.test.screens */
const SCREENS: readonly Screen[] = [
  { width: 1280, height: 800 },
  { width: 1920, height: 1080 },
  { width: 844, height: 390 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 320, height: 800 },
];

/** @hime5 plover.plover-act.fit.test.screen */
interface Screen {
  readonly width: number;
  readonly height: number;
}

/** @hime5 plover.plover-act.fit.test.written */
const WRITTEN = {
  none: 0,
  margin: 32,
  small: 24,
  large: 64,
  share: 0.5,
  shared: 0.3,
  tenth: 0.1,
  body: 0.6,
  text: 0.05,
};

const column = (read: (screen: Screen) => number): readonly number[] =>
  pipe(SCREENS, Arr.map(read));

/** @hime5 plover.plover-act.fit.test.bases */
const BASES: Bases = {
  px: column(() => SINGLE_UNIT),
  wide: column(({ width }) => width / PERCENT),
  high: column(({ height }) => height / PERCENT),
};

const fitted = (read: (screen: Screen) => number): Option.Option<string> =>
  fit({ values: column(read), bases: BASES, tolerance: 0.35 });

test("lengths measured on a few screens become the expression that produced them", () => {
  expect({
    fixed: fitted(() => WRITTEN.small),
    wide: fitted(({ width }) => width * WRITTEN.shared),
    sum: fitted(({ width, height }) => width * WRITTEN.share - height * WRITTEN.tenth),
    inset: fitted(({ width }) => width - WRITTEN.margin),
    smaller: fitted(({ width, height }) => Math.min(width, height) * WRITTEN.body),
    clamped: fitted(({ width }) =>
      Num.clamp(width * WRITTEN.text, { minimum: WRITTEN.small, maximum: WRITTEN.large }),
    ),
    nothing: fitted(() => WRITTEN.none),
    unknown: fitted(({ width, height }) => Math.sin(width) * height),
  }).toStrictEqual({
    fixed: Option.some("24px"),
    wide: Option.some("30cqw"),
    sum: Option.some("calc(50cqw + -10cqh)"),
    inset: Option.some("calc(-32px + 100cqw)"),
    smaller: Option.some("min(60cqw, 60cqh)"),
    clamped: Option.some("max(24px, min(5cqw, 64px))"),
    nothing: Option.some("0px"),
    unknown: Option.none(),
  });
});
