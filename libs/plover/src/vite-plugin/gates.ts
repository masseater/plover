import type { Plugin } from "vite-plus";

import {
  designSystemOnly,
  handWrittenSheets,
  shownOnly,
  sourceGates,
} from "#/check-source/index.ts";
import { fallbackFaces, fontFaces, logicalCss } from "#/style-theme/index.ts";

/** @internal */
export const gates = (): readonly Plugin[] => [
  shownOnly(),
  ...sourceGates(),
  ...designSystemOnly(handWrittenSheets),
  logicalCss(),
  ...fallbackFaces(),
  fontFaces(),
];
