import { Array as Arr, Number as Num, Option, Record as Rec, pipe } from "effect";

import { MIDWAY, ONLY_ENTRY } from "#/arithmetic/index.ts";
import { EMPTY_BOX, NO, SHOWN, YES } from "#/take/index.ts";
import type { Box, Look, Motion, Shot } from "#/take/index.ts";

import type { Frame, Seen } from "./frames.ts";
import type { Pose } from "./pose.ts";

/** @hime5 plover.plover-act.replay.shots.moved */
const MOVED = 0.6;

/** @hime5 plover.plover-act.replay.shots.precision */
const PRECISION = 4;

const rounded = (value: number): number => Num.round(value, PRECISION);

const held = (rows: readonly Seen[]): readonly Seen[] => {
  const kept: Seen[] = [];
  let last = Arr.findFirst(rows, ({ displayed }) => displayed);
  for (const row of rows) {
    if (row.displayed) {
      last = Option.some(row);
    }
    kept.push(...Option.toArray(last));
  }
  return kept;
};

const lookOf = ({ look, shown }: Seen): Look => {
  if (shown) {
    return { ...look, [SHOWN]: YES };
  }
  return { ...look, [SHOWN]: NO };
};

const motionOf = (rows: readonly Seen[]): Motion => {
  const column = (read: (pose: Pose) => number): readonly number[] =>
    pipe(
      rows,
      Arr.map(({ pose }) => rounded(read(pose))),
    );
  return {
    inline: column(({ inline }) => inline),
    block: column(({ block }) => block),
    turn: column(({ turn }) => turn),
    across: column(({ across }) => across),
    down: column(({ down }) => down),
  };
};

const changesIn = (looks: readonly Look[], first: Look): Shot["changes"] =>
  pipe(
    first,
    Rec.map((_value, name) =>
      pipe(
        looks,
        Arr.map((look) => look[name] ?? ""),
      ),
    ),
    Rec.filter((values, name) =>
      pipe(
        values,
        Arr.some((value) => value !== first[name]),
      ),
    ),
  );

const apart = (one: Box, other: Box): boolean =>
  Math.max(
    Math.abs(one.inline - other.inline),
    Math.abs(one.block - other.block),
    Math.abs(one.width - other.width),
    Math.abs(one.height - other.height),
  ) > MOVED;

const boxFor = (rows: readonly Seen[], text: string): Option.Option<Box> =>
  pipe(
    rows,
    Arr.findFirst((row) => row.displayed && row.text === text),
    Option.map(({ box }) => box),
  );

const drifted = (rows: readonly Seen[]): boolean =>
  pipe(
    rows,
    Arr.some(
      (row) =>
        row.displayed && Option.exists(boxFor(rows, row.text), (first) => apart(first, row.box)),
    ),
  );

/** @internal */
export const textsOf = (frames: readonly Frame[], order: number): readonly string[] =>
  pipe(
    frames,
    Arr.flatMap((frame) => Option.toArray(Arr.get(frame, order))),
    Arr.map(({ text }) => text),
    Arr.dedupe,
  );

const wordingIn = (rows: readonly Seen[], texts: readonly string[]): readonly number[] => {
  if (texts.length <= ONLY_ENTRY) {
    return [];
  }
  return pipe(
    rows,
    Arr.map(({ text }) => texts.indexOf(text)),
  );
};

/** @internal */
export const shotOf = (frames: readonly Frame[], order: number): Shot => {
  const rows = pipe(
    frames,
    Arr.flatMap((frame) => Option.toArray(Arr.get(frame, order))),
  );
  const texts = textsOf(frames, order);
  const kept = held(rows);
  const looks = pipe(
    rows,
    Arr.zipWith(kept, (row, last) => lookOf({ ...last, shown: row.shown })),
  );
  const look = Option.getOrElse(Arr.head(looks), (): Look => ({}));
  return {
    seen: pipe(
      rows,
      Arr.some(({ displayed }) => displayed),
    ),
    boxes: pipe(
      texts,
      Arr.map((text) => Option.getOrElse(boxFor(rows, text), () => EMPTY_BOX)),
    ),
    drifts: drifted(rows),
    skewed: pipe(
      kept,
      Arr.some(({ pose }) => pose.skewed),
    ),
    origin: Option.match(Arr.head(kept), {
      onNone: () => [MIDWAY, MIDWAY] as const,
      onSome: ({ origin }) => origin,
    }),
    look,
    changes: changesIn(looks, look),
    motion: motionOf(kept),
    wording: wordingIn(rows, texts),
  };
};
