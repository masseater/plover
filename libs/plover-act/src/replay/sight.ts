import { Effect } from "effect";

import { inPage } from "./in-page.ts";
import { contrasts, difference, lights } from "./pixels.ts";
import type { Gap } from "./pixels.ts";
import { hideWords, partAt, wordsShown } from "./words.ts";
import type { WordsShown } from "./words.ts";

/** @internal */
export const words = (): Promise<readonly WordsShown[]> => inPage(Effect.sync(wordsShown));

/** @internal */
export const hide = (hidden: boolean): Promise<void> => inPage(hideWords(hidden));

/** @internal */
export const contrast = (
  shown: string,
  hidden: string,
  list: readonly WordsShown[],
): Promise<readonly number[]> => inPage(contrasts(shown, hidden, list));

/** @internal */
export const light = (png: string): Promise<readonly number[]> => inPage(lights(png));

/** @internal */
export const compare = (one: string, other: string): Promise<Gap> => inPage(difference(one, other));

/** @internal */
export const partNear = (left: number, top: number): Promise<string> =>
  inPage(Effect.sync(() => partAt(left, top)));
