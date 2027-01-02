import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

import {
  LOWEST_ALLOWED,
  NO_AMOUNT,
  NO_ENTRIES,
  ONLY_ENTRY,
  PLACE_STEP,
  START_INDEX,
  indices,
} from "#/arithmetic/index.ts";
import { EMPTY_BOX, NO, SHOWN } from "#/take/index.ts";
import type { Motion, Part, Problem, Shot, Take } from "#/take/index.ts";

const heldPlaces = (wording: readonly number[], own: number): readonly number[] => {
  const kept: number[] = [];
  let last = Math.max(wording.indexOf(own), LOWEST_ALLOWED);
  for (const [place, found] of wording.entries()) {
    if (found === own) {
      last = place;
    }
    kept.push(last);
  }
  return kept;
};

const heldRow =
  <Value>(places: readonly number[]) =>
  (row: readonly Value[]): readonly Value[] =>
    pipe(
      places,
      Arr.flatMap((place) => Option.toArray(Arr.get(row, place))),
    );

const heldMotion = (motion: Motion, places: readonly number[]): Motion => {
  const hold = heldRow<number>(places);
  return {
    inline: hold(motion.inline),
    block: hold(motion.block),
    turn: hold(motion.turn),
    across: hold(motion.across),
    down: hold(motion.down),
  };
};

const columnOf = (shot: Shot, name: string, wording: number): Option.Option<string> =>
  pipe(
    Rec.get(shot.changes, name),
    Option.flatMap((row) => Arr.get(row, wording)),
    Option.orElse(() => Rec.get(shot.look, name)),
  );

const shownIn = (shot: Shot, wording: number): readonly string[] =>
  pipe(
    shot.wording,
    Arr.map((found, place) => {
      if (found === wording) {
        return Option.getOrElse(columnOf(shot, SHOWN, place), () => NO);
      }
      return NO;
    }),
  );

const shotFor = (shot: Shot, wording: number): Shot => {
  if (shot.wording.length === NO_ENTRIES) {
    return shot;
  }
  const places = heldPlaces(shot.wording, wording);
  const shown = shownIn(shot, wording);
  return {
    ...shot,
    boxes: [shot.boxes[wording] ?? EMPTY_BOX],
    seen: pipe(
      shown,
      Arr.some((found) => found !== NO),
    ),
    look: { ...shot.look, [SHOWN]: Option.getOrElse(Arr.head(shown), () => NO) },
    changes: { ...pipe(shot.changes, Rec.map(heldRow<string>(places))), [SHOWN]: shown },
    motion: heldMotion(shot.motion, places),
    wording: [],
  };
};

/** @hime5 plover.plover-act.expand.copy */
interface Copy {
  readonly from: number;
  readonly wording: number;
  readonly parent: number;
}

const isBlank = (text: string): boolean => Str.trim(text) === "";

const isLeafText = (parts: readonly Part[], order: number): boolean => {
  const own = Option.all([Arr.get(parts, order), Arr.get(parts, order - PLACE_STEP)]);
  return Option.exists(
    own,
    ([{ kind, parent, texts }, before]) =>
      kind === "text" &&
      parent === order - PLACE_STEP &&
      Arr.join(texts, "\n") === Arr.join(before.texts, "\n"),
  );
};

const leavesAfter = (parts: readonly Part[], from: number, wording: number): readonly Copy[] =>
  pipe(
    Option.toArray(Arr.get(parts, from + PLACE_STEP)),
    Arr.filter(() => isLeafText(parts, from + PLACE_STEP)),
    Arr.filter(({ texts }) => !isBlank(texts[wording] ?? "")),
    Arr.map(() => ({ from: from + PLACE_STEP, wording, parent: from })),
  );

const copiesAt = (parts: readonly Part[], part: Part, from: number): readonly Copy[] => {
  if (part.kind !== "text") {
    return pipe(
      indices(part.texts.length),
      Arr.flatMap((wording) => [
        { from, wording, parent: part.parent },
        ...leavesAfter(parts, from, wording),
      ]),
    );
  }
  return pipe(
    [{ from, wording: NO_AMOUNT, parent: part.parent }],
    Arr.filter(() => !isLeafText(parts, from) && !isBlank(part.texts[START_INDEX] ?? "")),
  );
};

/** @hime5 plover.plover-act.expand.placed */
interface Placed extends Copy {
  readonly under: number;
}

const placed = (parts: readonly Part[]): readonly Placed[] => {
  const found: Placed[] = [];
  const spots = new Map<number, number>();
  for (const [from, part] of parts.entries()) {
    for (const copy of copiesAt(parts, part, from)) {
      const under = spots.get(copy.parent) ?? copy.parent;
      spots.set(copy.from, found.length);
      found.push({ ...copy, under });
    }
  }
  return found;
};

const wordingAt = (take: Take, from: number, place: number): number =>
  pipe(
    Arr.get(take.shots, from),
    Option.flatMap(({ wording }) => Arr.get(wording, place)),
    Option.getOrElse(() => NO_AMOUNT),
  );

const partFor =
  (take: Take, stillPlace: number) =>
  ({ from, wording, under }: Placed): readonly Part[] =>
    pipe(
      Option.toArray(Arr.get(take.parts, from)),
      Arr.map((part): Part => {
        const own = { ...part, parent: under, texts: [part.texts[wording] ?? ""] };
        if (wordingAt(take, from, stillPlace) === wording) {
          return own;
        }
        return { ...own, attrs: { ...part.attrs, "aria-hidden": "true" } };
      }),
    );

/** @hime5 plover.plover-act.expand.most-wordings */
const MOST_WORDINGS = 60;

/** @internal */
export const wordingProblems = ({ parts }: Take): readonly Problem[] =>
  pipe(
    parts,
    Arr.flatMap(({ kind, label, texts }, order) => {
      if (kind === "text" && texts.length > ONLY_ENTRY && !isLeafText(parts, order)) {
        return [
          {
            part: label,
            what: "Its words change while other elements stand next to them. Give the changing words an element of their own",
          },
        ];
      }
      if (kind !== "text" && texts.length > MOST_WORDINGS) {
        return [
          {
            part: label,
            what: `Its words change ${texts.length} times, and each wording ships as an element. Keep it to ${MOST_WORDINGS}`,
          },
        ];
      }
      return [];
    }),
  );

/** @internal */
export const expanded = (take: Take, stillPlace: number): Take => {
  const copies = placed(take.parts);
  return {
    ...take,
    parts: pipe(copies, Arr.flatMap(partFor(take, stillPlace))),
    shots: pipe(
      copies,
      Arr.flatMap(({ from, wording }) =>
        pipe(
          Option.toArray(Arr.get(take.shots, from)),
          Arr.map((shot) => shotFor(shot, wording)),
        ),
      ),
    ),
  };
};
