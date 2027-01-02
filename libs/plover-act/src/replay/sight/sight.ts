import { Effect, flow } from "effect";

import { inPage } from "#/replay/in-page.ts";

import { contrasts, difference, lights } from "./pixels.ts";
import type { Gap } from "./pixels.ts";
import { hideWords, partAt, wordsShown } from "./words.ts";
import type { WordsShown } from "./words.ts";

/** @internal */
export const words: () => Promise<readonly WordsShown[]> = flow(
  () => Effect.sync(() => wordsShown(document)),
  inPage,
);

/** @internal */
export const hide: (hidden: boolean) => Promise<void> = flow(hideWords, inPage);

/** @internal */
export const contrast: (
  shown: string,
  hidden: string,
  list: readonly WordsShown[],
) => Promise<readonly number[]> = flow(contrasts, inPage);

/** @internal */
export const light: (png: string) => Promise<readonly number[]> = flow(lights, inPage);

/** @internal */
export const compare: (one: string, other: string) => Promise<Gap> = flow(difference, inPage);

/** @internal */
export const partNear: (left: number, top: number) => Promise<string> = flow(
  (left: number, top: number) => Effect.sync(() => partAt(document, left, top)),
  inPage,
);
