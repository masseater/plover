import type { Plugin } from "vite-plus";

import { actPreview } from "./act-preview.ts";
import { acts } from "./acts.ts";

/** @internal */
export const actPlugins = (): Plugin[] => [...acts(), actPreview()];
