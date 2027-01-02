import { DAY_GROUPS } from "./day-groups.ts";
import { GUARDED } from "./guarded.ts";
import { KIT_CHOICES } from "./kit-choices.ts";
import { KIT_FIELDS } from "./kit-fields.ts";
import { KIT_LISTS } from "./kit-lists.ts";
import { KIT_OVERLAYS } from "./kit-overlays.ts";
import { MARKED_ITEMS } from "./marked-items.ts";
import { NAVIGATION } from "./navigation.ts";
import { NOTICES } from "./notices.ts";

/** @hime5 dorvelin-gallery.kit */
export const KIT = {
  ...DAY_GROUPS,
  ...GUARDED,
  ...KIT_CHOICES,
  ...KIT_FIELDS,
  ...KIT_LISTS,
  ...KIT_OVERLAYS,
  ...MARKED_ITEMS,
  ...NAVIGATION,
  ...NOTICES,
};
