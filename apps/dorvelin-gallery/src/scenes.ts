import { AMOUNTS } from "#/gallery/amounts.ts";
import { BEHAVIORS } from "#/gallery/behaviors.ts";
import { COMPOSITES } from "#/gallery/composites.ts";
import { DATES } from "#/gallery/dates.ts";
import { FIELDS } from "#/gallery/fields.ts";
import { FLOWS } from "#/gallery/flows.ts";
import { KIT } from "#/gallery/kit.ts";
import { LISTS } from "#/gallery/lists.ts";
import { pickers } from "#/gallery/pickers.ts";
import { WRITING } from "#/gallery/writing.ts";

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
