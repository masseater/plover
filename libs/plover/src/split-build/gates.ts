import type { Plugin } from "vite-plus";

import { i18nGate } from "./i18n-only.ts";
import { logicalCss } from "./logical-css.ts";
import { shownOnly } from "./shown-only.ts";
import { sourceGate } from "./source-gate.ts";

/** @internal */
export const gates = (): readonly Plugin[] => [shownOnly(), sourceGate(i18nGate), logicalCss()];
