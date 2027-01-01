import type { Plugin } from "vite-plus";

import { designSystemOnly, handWrittenSheets, sourceGates } from "#/check-source/index.ts";
import { fallbackFaces, fontFaces, logicalCss } from "#/style-theme/index.ts";

/** @internal */
export const gates = (): readonly Plugin[] => [
  ...sourceGates(),
  ...designSystemOnly(handWrittenSheets),
  logicalCss(),
  ...fallbackFaces(),
  fontFaces(),
];
