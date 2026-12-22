import { AMOUNTS } from "./gallery/amounts.ts";
import { COMPOSITES } from "./gallery/composites.ts";
import { FIELDS } from "./gallery/fields.ts";
import { LISTS } from "./gallery/lists.ts";
import { pickers } from "./gallery/pickers.ts";

/**
 * @hime5 dorvelin.stage.scenes
 * @internal
 */
export const SCENES = { ...pickers, ...LISTS, ...FIELDS, ...AMOUNTS, ...COMPOSITES };
