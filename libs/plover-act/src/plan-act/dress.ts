import { Array as Arr, Option, Record as Rec, pipe } from "effect";

import type { Part, Shot, Take } from "#/take/index.ts";

import { TEXT_LOOKS } from "./paint-names.ts";
import { underlinedShots } from "./underline.ts";

const written: <Value>(record: Readonly<Record<string, Value>>) => Readonly<Record<string, Value>> =
  Rec.filter((_value, name) => TEXT_LOOKS.has(name));

const wearing =
  ({ look, changes }: Shot) =>
  (shot: Shot): Shot => ({
    ...shot,
    look: { ...written(look), ...shot.look },
    changes: { ...written(changes), ...shot.changes },
  });

const dressedShot =
  (parts: readonly Part[], shots: readonly Shot[]) =>
  (shot: Shot, order: number): Shot =>
    pipe(
      Arr.get(parts, order),
      Option.filter(({ kind }) => kind === "text"),
      Option.flatMap(({ parent }) => Arr.get(shots, parent)),
      Option.match({ onNone: () => shot, onSome: (owner) => wearing(owner)(shot) }),
    );

/** @internal */
export const dressed = (take: Take): Take => {
  const shots = pipe(take.shots, Arr.map(dressedShot(take.parts, take.shots)));
  return { ...take, shots: underlinedShots(take.parts, shots) };
};
