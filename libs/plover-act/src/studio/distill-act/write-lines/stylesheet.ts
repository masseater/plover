import { Array as Arr, Record as Rec, String as Str, pipe } from "effect";

import { PLACE_STEP } from "#/arithmetic/index.ts";

import type { Line, Stop } from "./lines.ts";

type RuleLine = Extract<Line, { kind: "rule" }>;

type TrackLine = Extract<Line, { kind: "track" }>;

/**
 * @hime5 plover.plover-act.stylesheet.naming
 * @internal
 */
export type Naming = (part: number) => string;

const isRule = (line: Line): line is RuleLine => line.kind === "rule";

const isTrack = (line: Line): line is TrackLine => line.kind === "track";

const written = (props: Readonly<Record<string, string>>): string =>
  pipe(
    Rec.toEntries(props),
    Arr.map(([name, value]) => `${name}: ${value};`),
    Arr.join(" "),
  );

const wrapped = (test: string, body: string): string => {
  if (test === "") {
    return body;
  }
  return `@container act ${test} { ${body} }`;
};

/** @hime5 plover.plover-act.stylesheet.block */
interface Block {
  readonly part: number;
  readonly test: string;
  readonly props: Readonly<Record<string, string>>;
}

const keyOf = ({ part, test }: Pick<Block, "part" | "test">): string => `${test}\n${part}`;

const gathered = (blocks: readonly Block[]): readonly Block[] => {
  const found = new Map<string, Block>();
  for (const block of blocks) {
    const known = found.get(keyOf(block)) ?? { ...block, props: {} };
    found.set(keyOf(block), { ...known, props: { ...known.props, ...block.props } });
  }
  return [...found.values()];
};

const trackName = (naming: Naming, { part, prop }: TrackLine): string => `${naming(part)}-${prop}`;

/** @hime5 plover.plover-act.stylesheet.named */
interface Named {
  readonly track: TrackLine;
  readonly name: string;
  readonly shared: string;
}

const namedTracks = (naming: Naming, tracks: readonly TrackLine[]): readonly Named[] =>
  pipe(
    Arr.groupBy(tracks, (track) => trackName(naming, track)),
    Rec.toEntries,
    Arr.flatMap(([shared, found]) =>
      pipe(
        found,
        Arr.map((track, order) => {
          if (track.test === "") {
            return { track, name: shared, shared: "" };
          }
          return { track, name: `${shared}-${order + PLACE_STEP}`, shared: `--${shared}` };
        }),
      ),
    ),
  );

const switches = (named: readonly Named[]): readonly Block[] =>
  pipe(
    named,
    Arr.filter(({ shared }) => shared !== ""),
    Arr.map(({ track, name, shared }) => ({
      part: track.part,
      test: track.test,
      props: { [shared]: name },
    })),
  );

const playedName = ({ name, shared }: Named): string => {
  if (shared === "") {
    return name;
  }
  return `var(${shared}, none)`;
};

const players = (named: readonly Named[]): readonly Block[] =>
  pipe(
    Arr.groupBy(named, ({ track }) => String(track.part)),
    Rec.values,
    Arr.map((own) => ({
      part: Arr.headNonEmpty(own).track.part,
      test: "",
      props: {
        "animation-name": pipe(own, Arr.map(playedName), Arr.dedupe, Arr.join(", ")),
      },
    })),
  );

const stopText = (prop: string, stepped: boolean, { place, value }: Stop): string => {
  if (stepped) {
    return `${place}% { ${prop}: ${value}; animation-timing-function: step-end; }`;
  }
  return `${place}% { ${prop}: ${value}; }`;
};

const keyframes = ({ track, name }: Named): string => {
  const stops = pipe(
    track.stops,
    Arr.map((stop) => stopText(track.prop, track.stepped, stop)),
    Arr.join(" "),
  );
  return `@keyframes ${name} { ${stops} }`;
};

/** @hime5 plover.plover-act.stylesheet.em */
const EM = /\dem\b/u;

const needsSize = ({ props }: Block): boolean => {
  const { "font-size": _size, ...rest } = props;
  return "line-height" in rest || EM.test(written(rest)) || "font-family" in rest;
};

const lettered = (blocks: readonly Block[]): readonly Block[] => {
  const sized = new Set(
    pipe(
      blocks,
      Arr.filter(needsSize),
      Arr.map(({ part }) => part),
    ),
  );
  return pipe(
    blocks,
    Arr.map((block) => {
      if (sized.has(block.part)) {
        return block;
      }
      const { "font-size": _size, ...rest } = block.props;
      return { ...block, props: rest };
    }),
  );
};

/** @internal */
export const styleSheet = (naming: Naming, lines: readonly Line[]): readonly string[] => {
  const named = namedTracks(naming, pipe(lines, Arr.filter(isTrack)));
  const blocks = gathered([
    ...pipe(lines, Arr.filter(isRule)),
    ...players(named),
    ...switches(named),
  ]);
  return [
    ...pipe(
      lettered(blocks),
      Arr.filter(({ props }) => !Rec.isEmptyReadonlyRecord(props)),
      Arr.map(({ part, test, props }) => {
        const selector = Str.repeat(`.${naming(part)}`, PLACE_STEP + PLACE_STEP);
        return wrapped(test, `${selector} { ${written(props)} }`);
      }),
    ),
    ...pipe(named, Arr.map(keyframes)),
  ];
};
