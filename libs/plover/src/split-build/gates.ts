import type { Plugin } from "vite-plus";

import { bundleBudget } from "./bundle-budget.ts";
import { designSystemOnly, handWrittenSheets } from "./design-system-only.ts";
import { fallbackFaces, fontFaces } from "./font-faces.ts";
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
  bundleBudget(),
];
