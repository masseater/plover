import type { Plugin } from "vite-plus";

import type { Declared } from "#/declare-site/index.ts";

import { actPreview } from "./act-preview.ts";
import { acts } from "./acts.ts";

/** @internal */
export const actPlugins = (declared: Declared): Plugin[] => [...acts(declared), actPreview()];
