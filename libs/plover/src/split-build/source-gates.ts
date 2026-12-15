import type { Plugin } from "vite-plus";

import { domSinkGate } from "./dom-sinks.ts";
import { expiredFlagGate } from "./expired-flags.ts";
import { i18nGate } from "./i18n-only.ts";
import { rawConsoleGate } from "./raw-console.ts";
import { semanticGate } from "./semantic-ui.ts";
import { sourceGate } from "./source-gate.ts";

/** @internal */
export const sourceGates = (): readonly Plugin[] => [
  sourceGate(i18nGate),
  sourceGate(semanticGate),
  sourceGate(domSinkGate),
  sourceGate(rawConsoleGate),
  sourceGate(expiredFlagGate()),
];
