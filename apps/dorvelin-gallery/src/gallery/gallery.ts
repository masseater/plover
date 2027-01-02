import { BEHAVIORS } from "#/gallery/behaviors/index.ts";
import { KIT } from "#/gallery/kit/index.ts";

import { AMOUNTS } from "./amounts.ts";
import { COMPOSITES } from "./composites.ts";
import { DATES } from "./dates.ts";
import { FIELDS } from "./fields.ts";
import { FLOWS } from "./flows.ts";
import { LISTS } from "./lists.ts";
import { pickers } from "./pickers.ts";
import { WRITING } from "./writing.ts";

/**
 * @hime5 dorvelin-gallery.scenes
 * @internal
 */
export const SCENES = {
  ...pickers,
  ...LISTS,
  ...FIELDS,
  ...AMOUNTS,
  ...COMPOSITES,
  ...FLOWS,
  ...BEHAVIORS,
  ...KIT,
  ...DATES,
  ...WRITING,
};
