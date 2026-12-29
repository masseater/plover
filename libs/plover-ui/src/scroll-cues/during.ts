import { Array as Arr, pipe } from "effect";

/**
 * @hime5 plover.design-system.scroll-cues.during
 * @stability experimental
 */
export interface During {
  readonly line: string;
  readonly span: string;
}

/**
 * @hime5 plover.design-system.scroll-cues.stretch
 * @stability experimental
 */
export type Stretch = Readonly<{ from: number; to: number }>;

/** @hime5 plover.design-system.scroll-cues.whole */
const WHOLE = 100;

/** @hime5 plover.design-system.scroll-cues.digits */
const DIGITS = 4;

/** @internal */
export const percentOf = (part: number): string =>
  `${String(Number((part * WHOLE).toFixed(DIGITS)))}%`;

/** @internal */
export const spanOver = (phase: "cover" | "contain", { from, to }: Stretch): string =>
  `${phase} ${percentOf(from)} ${phase} ${percentOf(to)}`;

const joined = (durings: readonly During[], read: (during: During) => string): string =>
  pipe(durings, Arr.map(read), Arr.join(", "));

/** @internal */
export const duringStyle = (durings: readonly During[]): Readonly<Record<string, string>> => ({
  "--during-line": joined(durings, ({ line }) => line),
  "--during-span": joined(durings, ({ span }) => span),
});
