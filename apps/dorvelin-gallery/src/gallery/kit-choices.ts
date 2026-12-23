import {
  Accordion,
  AccordionItem,
  Checkbox,
  CheckboxGroup,
  Collapsible,
  Switch,
  Tabs,
  Toggle,
  ToggleGroup,
  valuesIn,
  makeRadioGroup,
} from "@r_masseater/dorvelin";
import { Array as Arr, Schema, pipe } from "effect";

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

/** @hime5 dorvelin-gallery.checkbox-group */
const checkboxGroup = scene({
  init: { value: Arr.empty<string>() },
  view: (html, { value }, set) =>
    CheckboxGroup(html, {
      props: { value, allValues: ["mon", "tue"] },
      onEmit: { Updated: (event) => set({ value: [...event.value] }) },
      view: ({ root }) => {
        const boxes = pipe(
          DAYS,
          Arr.map((day) => {
            const box = Checkbox(html, {
              key: day.value,
              props: { value: day.value },
              view: (parts) => parts.root(html.button),
            });
            return html.label.children(box, day.label);
          }),
        );
        return root(html.div.attr("aria-label", "Open days").children(...boxes));
      },
    }),
});

const firstDay = (): (typeof DAYS)[number]["value"] => "mon";

/** @hime5 dorvelin-gallery.day-radio-group */
const DayRadioGroup = makeRadioGroup({ value: Schema.Literals(["mon", "tue"]) });

/** @hime5 dorvelin-gallery.radio-group */
const radioGroup = scene({
  init: { value: firstDay() },
  view: (html, { value }, set) =>
    DayRadioGroup(html, {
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

/** @hime5 dorvelin-gallery.toggle-group */
const toggleGroup = scene({
  init: { value: valuesIn("mon") },
  view: (html, { value }, set) =>
    ToggleGroup(html, {
      props: { value, items: DAYS },
      onEmit: (event) => set({ value: [...event.value] }),
      view: ({ root, item }) => {
        const items = pipe(
          DAYS,
          Arr.map((day) => item({ element: html.button.children(day.label), value: day.value })),
        );
        return root(html.div.attr("aria-label", "Shown days").children(...items));
      },
    }),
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

/** @hime5 dorvelin-gallery.accordion */
const accordion = scene({
  init: { value: valuesIn("mon") },
  view: (html, { value }, set) =>
    Accordion(html, {
      props: { value },
      onEmit: { Toggled: (event) => set({ value: [...event.value] }) },
      view: ({ root }) => {
        const items = pipe(
          DAYS,
          Arr.map((day, index) =>
            AccordionItem(html, {
              key: day.value,
              props: { value: day.value, index },
              view: (item) => {
                const trigger = item.trigger(html.button.children(day.label));
                const header = item.header(html.h3.children(trigger));
                return item.root(html.div).children(header, item.panel(html.div.children("Open")));
              },
            }),
          ),
        );
        return root(html.div.children(...items));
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
  checkboxGroup,
  radioGroup,
  switched,
  toggle,
  toggleGroup,
  tabs,
  accordion,
  collapsible,
} as const;
