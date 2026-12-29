import {
  Popover as KitPopover,
  PreviewCard as KitPreviewCard,
  Tooltip as KitTooltip,
} from "@r_masseater/dorvelin";

import { kitComponent } from "#/kit-slots/index.ts";

/** @stability experimental */
export const Popover = kitComponent("popover", KitPopover);

/** @stability experimental */
export const PreviewCard = kitComponent("preview-card", KitPreviewCard);

/** @stability experimental */
export const Tooltip = kitComponent("tooltip", KitTooltip);
