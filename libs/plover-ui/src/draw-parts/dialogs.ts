import {
  AlertDialog as KitAlertDialog,
  Dialog as KitDialog,
  Drawer as KitDrawer,
} from "@r_masseater/dorvelin";

import { kitComponent } from "#/kit-slots/index.ts";

/** @stability experimental */
export const AlertDialog = kitComponent("alert-dialog", KitAlertDialog);

/** @stability experimental */
export const Dialog = kitComponent("dialog", KitDialog);

/** @stability experimental */
export const Drawer = kitComponent("drawer", KitDrawer);
