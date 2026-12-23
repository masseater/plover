import { NavigationMenu } from "@r_masseater/dorvelin";
import { Array as Arr, pipe } from "effect";

import { stateless } from "#/flag.ts";
import { scene, unheard } from "#/scene.ts";

/** @hime5 dorvelin-gallery.menus */
const MENUS = [
  { value: "products", label: "Products", page: "Editor" },
  { value: "company", label: "Company", page: "About" },
] as const;

const noMenu = (): string | null => stateless();

/** @hime5 dorvelin-gallery.navigation-menu */
const navigationMenu = scene({
  init: { value: noMenu() },
  view: (html, { value }, set) =>
    NavigationMenu(html, {
      props: { value },
      onEmit: {
        RequestedOpen: (event) => set({ value: event.value }),
        RequestedClose: () => set({ value: noMenu() }),
        Settled: unheard,
      },
      view: ({ root, list, item, trigger, link, positioner, popup, viewport, value: shown }) => {
        const items = pipe(
          MENUS,
          Arr.map((menu) => {
            const opener = trigger({
              element: html.button.children(menu.label),
              value: menu.value,
            });
            return item(html.li.children(opener));
          }),
        );
        const pages = pipe(
          MENUS,
          Arr.filter((menu) => menu.value === shown),
          Arr.map((menu) => {
            const element = html.a.attr("href", "#page").children(menu.page);
            return html.div.key(menu.value).children(link({ element }));
          }),
        );
        const frame = popup(html.div).children(viewport(html.div).children(...pages));
        const menus = list(html.ul).children(...items);
        const panels = positioner(html.div.children(frame));
        return root(html.nav.attr("aria-label", "Site").children(menus, panels));
      },
    }),
});

/** @hime5 dorvelin-gallery.navigation */
export const NAVIGATION = { navigationMenu } as const;
