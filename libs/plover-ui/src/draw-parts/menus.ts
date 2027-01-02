import {
  CommandPalette as DorvelinCommandPalette,
  ContextMenu as KitContextMenu,
  Menu as KitMenu,
  NavigationLinks as KitNavigationLinks,
  NavigationMenu as KitNavigationMenu,
  Toolbar as KitToolbar,
  TriggerMenu as DorvelinTriggerMenu,
} from "@r_masseater/dorvelin";
import { Menubar as KitMenubar } from "effect/ui/kit";

import { kitComponent } from "#/kit-slots/index.ts";

/** @stability experimental */
export const CommandPalette: typeof DorvelinCommandPalette = kitComponent(
  "command-palette",
  DorvelinCommandPalette,
);

/** @stability experimental */
export const ContextMenu = kitComponent("context-menu", KitContextMenu);

/** @stability experimental */
export const Menu: typeof KitMenu = kitComponent("menu", KitMenu);

/** @stability experimental */
export const Menubar = kitComponent("menubar", KitMenubar);

/** @stability experimental */
export const NavigationLinks = kitComponent("navigation-links", KitNavigationLinks);

/** @stability experimental */
export const NavigationMenu = kitComponent("navigation-menu", KitNavigationMenu);

/** @stability experimental */
export const Toolbar = kitComponent("toolbar", KitToolbar);

/** @stability experimental */
export const TriggerMenu = kitComponent("trigger-menu", DorvelinTriggerMenu);
