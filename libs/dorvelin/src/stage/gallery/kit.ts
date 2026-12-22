import { KIT_CHOICES } from "./kit-choices.ts";
import { KIT_FIELDS } from "./kit-fields.ts";
import { KIT_LISTS } from "./kit-lists.ts";
import { KIT_OVERLAYS } from "./kit-overlays.ts";
import { NOTICES } from "./notices.ts";

/** @hime5 dorvelin.stage.kit */
export const KIT = { ...KIT_CHOICES, ...KIT_FIELDS, ...KIT_LISTS, ...KIT_OVERLAYS, ...NOTICES };
