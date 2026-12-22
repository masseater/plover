import { Array as Arr, pipe } from "effect";

import { Button } from "#/button/index.ts";
import { Dialog } from "#/dialog/index.ts";
import { Switch, Tabs, Toggle } from "#/kit-parts/index.ts";
import { agentMarks } from "#/operate-screen/index.ts";
import { opening, scene, unheard } from "#/stage/scene.ts";
import { Input } from "#/text-input/index.ts";

/** @hime5 dorvelin.stage.guarded-tabs */
const PAGES = [
  { value: "general", label: "General" },
  { value: "keys", label: "Keys" },
] as const;

/** @hime5 dorvelin.stage.marked */
const marked = scene({
  init: { pressed: "", starred: false },
  refuses: (patch) => patch.starred === true,
  view: (html, { pressed, starred }, set) => {
    const hidden = Input(html, {
      element: html.input.attrs({ "aria-label": "Internal note", ...agentMarks({ hidden: true }) }),
      props: { value: "internal" },
    });
    const secret = Input(html, {
      element: html.input.attrs({ "aria-label": "Access key", ...agentMarks({ secret: true }) }),
      props: { value: "sk-123" },
    });
    const guarded = agentMarks({ confirm: "This cannot be undone" });
    const remove = Button(html, {
      element: html.button.attrs(guarded).children("Remove all"),
      onPress: set({ pressed: "removed" }),
    });
    const star = Toggle(html, {
      element: html.button.children("Star"),
      props: { pressed: starred },
      onToggle: (event) => set({ starred: event.pressed }),
    });
    return html.div.children(hidden, secret, remove, star, html.output.children(pressed));
  },
});

/** @hime5 dorvelin.stage.enclosed */
const enclosed = scene({
  init: { tab: "general", open: false, wifi: false },
  view: (html, { tab: shown, open, wifi }, set) => {
    const wifiSwitch = Switch(html, {
      props: { checked: wifi },
      onToggle: ({ checked }) => set({ wifi: checked }),
      view: ({ root }) => root(html.button.attr("aria-label", "Wi-Fi")),
    });
    const settings = Dialog(html, {
      props: { open },
      onEmit: { ...opening(set), Settled: unheard },
      view: (parts) => {
        const title = parts.title(html.h2.children("Settings"));
        const popup = parts.popup(html.div).children(title, wifiSwitch);
        const portal = parts.portal(html.div.children(popup));
        return html.div.children(parts.trigger(html.button.children("Settings")), portal);
      },
    });
    return Tabs(html, {
      props: { value: shown, tabs: PAGES },
      onEmit: { Selected: (event) => set({ tab: event.value }) },
      view: ({ root, list, tab, panel }) => {
        const buttons = pipe(
          PAGES,
          Arr.map((page) => tab({ element: html.button.children(page.label), value: page.value })),
        );
        const general = panel({ element: html.div.children("Nothing here"), value: "general" });
        const keys = panel({ element: html.div.children(settings), value: "keys" });
        const row = list(html.div.attr("aria-label", "Pages").children(...buttons));
        return root(html.div.children(row, general, keys));
      },
    });
  },
});

/** @hime5 dorvelin.stage.guarded */
export const GUARDED = { marked, enclosed } as const;
