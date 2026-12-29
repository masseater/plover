import { Array as Arr, Option, Record as Rec, pipe } from "effect";

import { ONE } from "#/arithmetic/index.ts";
import type { Look, Part, Shot } from "#/take/index.ts";

import { UNDERLINE_LOOKS } from "./paint-names.ts";

/**
 * @hime5 plover.plover-act.underline.underlined-by
 * @internal
 */
export const UNDERLINED_BY = "underlined-by";

/**
 * @hime5 plover.plover-act.underline.sources
 * @internal
 */
export const UNDERLINE_SOURCES = { above: "above", several: "several" } as const;

/** @hime5 plover.plover-act.underline.names */
const NAMES: ReadonlySet<string> = new Set(UNDERLINE_LOOKS);

/** @hime5 plover.plover-act.underline.closed */
const CLOSED = /^(?:inline-|absolute|fixed)/u;

const [DRAWN_BY] = UNDERLINE_LOOKS;

const isDrawn = ({ look, changes }: Shot): boolean =>
  (look[DRAWN_BY] ?? "none") !== "none" || DRAWN_BY in changes;

const isClosed = ({ look }: Shot): boolean =>
  CLOSED.test(look["display"] ?? "") || CLOSED.test(look["position"] ?? "");

const named: <Value>(record: Readonly<Record<string, Value>>) => Readonly<Record<string, Value>> =
  Rec.filter((_value, name) => NAMES.has(name));

const unnamed: <Value>(record: Readonly<Record<string, Value>>) => Readonly<Record<string, Value>> =
  Rec.filter((_value, name) => !NAMES.has(name));

const above = (parts: readonly Part[], shots: readonly Shot[], order: number): readonly Shot[] => {
  const over = Option.gen(function* over() {
    const part = yield* Arr.get(parts, order);
    const shot = yield* Arr.get(shots, order);
    const owner = yield* Arr.get(shots, part.parent);
    return { parent: part.parent, owner, isOpen: part.kind === "text" || !isClosed(shot) };
  });
  return pipe(
    over,
    Option.filter(({ isOpen }) => isOpen),
    Option.match({
      onNone: () => [],
      onSome: ({ parent, owner }) => [
        ...pipe([owner], Arr.filter(isDrawn)),
        ...above(parts, shots, parent),
      ],
    }),
  );
};

const signature = ({ look, changes }: Shot): string =>
  pipe(
    UNDERLINE_LOOKS,
    Arr.map((name) => Arr.join([look[name] ?? "", ...(changes[name] ?? [])], " ")),
    Arr.join("; "),
  );

const sourceOf = (shot: Shot, lines: readonly Shot[]): Look => {
  if (pipe(lines, Arr.map(signature), Arr.dedupe).length > ONE) {
    return { [UNDERLINED_BY]: UNDERLINE_SOURCES.several };
  }
  if (isDrawn(shot)) {
    return {};
  }
  return { [UNDERLINED_BY]: UNDERLINE_SOURCES.above };
};

/** @internal */
export const underlinedShots = (parts: readonly Part[], shots: readonly Shot[]): readonly Shot[] =>
  pipe(
    shots,
    Arr.map((shot, order) => {
      const lines = [...pipe([shot], Arr.filter(isDrawn)), ...above(parts, shots, order)];
      return Option.match(Arr.head(lines), {
        onNone: () => shot,
        onSome: (nearest) => ({
          ...shot,
          look: { ...shot.look, ...named(nearest.look), ...sourceOf(shot, lines) },
          changes: { ...unnamed(shot.changes), ...named(nearest.changes) },
        }),
      });
    }),
  );
