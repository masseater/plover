import type { Plugin } from "vite-plus";

import { designSystemOnly } from "./design-system-only.ts";
import { fallbackFaces, fontFaces } from "./font-faces.ts";
import { handWrittenSheets } from "./hand-written-sheets.ts";
import { logicalCss } from "./logical-css.ts";
import { shownOnly } from "./shown-only.ts";
import { sourceGates } from "./source-gates.ts";

/** @internal */
export const gates = (): readonly Plugin[] => [
  shownOnly(),
  ...sourceGates(),
  ...designSystemOnly(handWrittenSheets),
  logicalCss(),
  ...fallbackFaces(),
  fontFaces(),
];
