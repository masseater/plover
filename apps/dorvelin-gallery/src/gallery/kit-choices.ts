import { Checkbox, Collapsible, Switch, Tabs, Toggle, RadioGroup } from "@r_masseater/dorvelin";
import { Array as Arr, pipe } from "effect";

import { scene, unheard } from "#/scene.ts";

/** @hime5 dorvelin-gallery.days */
const DAYS = [
  { value: "mon", label: "Monday" },
  { value: "tue", label: "Tuesday" },
] as const;

/** @hime5 dorvelin-gallery.checkbox */
const checkbox = scene({
  init: { checked: false },
  view: (html, { checked }, set) =>
    Checkbox(html, {
      props: { checked },
      onEmit: { Toggled: (event) => set({ checked: event.checked }) },
      view: ({ root }) => html.label.children(root(html.button), "Terms"),
    }),
});

/** @hime5 dorvelin-gallery.radio-group */
const radioGroup = scene({
  init: { value: "mon" },
  view: (html, { value }, set) =>
    RadioGroup(html, {
      props: { value, items: DAYS },
      onEmit: { Picked: (event) => set({ value: event.value }) },
      view: ({ root, radio }) => {
        const radios = pipe(
          DAYS,
          Arr.map((day) => radio({ element: html.button.children(day.label), value: day.value })),
        );
        return root(html.div.attr("aria-label", "Day").children(...radios));
      },
    }),
});

/** @hime5 dorvelin-gallery.switch */
const switched = scene({
  init: { checked: false },
  view: (html, { checked }, set) =>
    Switch(html, {
      props: { checked },
      onToggle: (event) => set({ checked: event.checked }),
      view: ({ root, thumb }) => {
        const knob = thumb(html.span);
        return html.label.children(root(html.button.children(knob)), "Alerts");
      },
    }),
});

/** @hime5 dorvelin-gallery.toggle */
const toggle = scene({
  init: { pressed: false },
  view: (html, { pressed }, set) =>
    Toggle(html, {
      props: { pressed },
      onToggle: (event) => set({ pressed: event.pressed }),
    }).children("Bold"),
});

/** @hime5 dorvelin-gallery.tabs */
const tabs = scene({
  init: { value: "mon" },
  view: (html, { value }, set) =>
    Tabs(html, {
      props: { value, tabs: DAYS },
      onEmit: { Selected: (event) => set({ value: event.value }) },
      view: ({ root, list, tab, panel }) => {
        const buttons = pipe(
          DAYS,
          Arr.map((day) => tab({ element: html.button.children(day.label), value: day.value })),
        );
        const panels = pipe(
          DAYS,
          Arr.map((day) =>
            panel({ element: html.div.children(`On ${day.label}`), value: day.value }),
          ),
        );
        const row = list(html.div.attr("aria-label", "Days").children(...buttons));
        return root(html.div.children(row, ...panels));
      },
    }),
});

/** @hime5 dorvelin-gallery.collapsible */
const collapsible = scene({
  init: { open: false },
  view: (html, { open }, set) =>
    Collapsible(html, {
      props: { open },
      onEmit: { Toggled: (event) => set({ open: event.open }), Settled: unheard },
      view: ({ root, trigger, panel }) => {
        const button = trigger(html.button.children("Details"));
        const print = panel(html.div.children("Small print"));
        return root(html.div.children(button, print));
      },
    }),
});

/** @hime5 dorvelin-gallery.kit-choices */
export const KIT_CHOICES = {
  checkbox,
  radioGroup,
  switched,
  toggle,
  tabs,
  collapsible,
} as const;
