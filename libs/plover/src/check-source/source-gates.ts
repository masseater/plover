import type { Plugin } from "vite-plus";

import { determinismGate } from "./determinism.ts";
import { domSinkGate } from "./dom-sinks.ts";
import { expiredFlagGate } from "./expired-flags.ts";
import { i18nGate } from "./i18n-only.ts";
import { rawConsoleGate } from "./raw-console.ts";
import { semanticGate } from "./semantic-ui.ts";
import { shownGate } from "./shown-only.ts";
import { sourceChecks } from "./source-gate.ts";
import type { Gate } from "./source-gate.ts";

/** @internal */
export const appGates = (): readonly Gate[] => [
  i18nGate,
  semanticGate,
  domSinkGate,
  rawConsoleGate,
  determinismGate,
  expiredFlagGate(),
  shownGate,
];

/** @internal */
export const sourceGates = (): readonly Plugin[] => [
  sourceChecks("plover:source-checks", appGates()),
];
