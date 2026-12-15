import type { Plugin } from "vite-plus";

import { designSystemOnly, handWrittenSheets } from "./design-system-only.ts";
import { domSinkGate } from "./dom-sinks.ts";
import { i18nGate } from "./i18n-only.ts";
import { logicalCss } from "./logical-css.ts";
import { semanticGate } from "./semantic-ui.ts";
import { shownOnly } from "./shown-only.ts";
import { sourceGate } from "./source-gate.ts";

/** @internal */
export const gates = (): readonly Plugin[] => [
  shownOnly(),
  sourceGate(i18nGate),
  ...designSystemOnly(handWrittenSheets),
  sourceGate(semanticGate),
  sourceGate(domSinkGate),
  logicalCss(),
];
