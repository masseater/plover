import {
  Accordion,
  AccordionItem,
  Checkbox,
  CheckboxGroup,
  ToggleGroup,
  valuesIn,
} from "@r_masseater/dorvelin";
import { Array as Arr, pipe } from "effect";
import { Field } from "effect/ui/kit";

import { scene } from "#/gallery/scene.ts";

/** @hime5 dorvelin-gallery.day-groups.days */
interface Days {
  readonly chosen: readonly string[];
  readonly multiple: boolean;
  readonly refused?: boolean;
  readonly items: readonly Readonly<{
    value: string;
    label: string;
    disabled?: boolean;
    readOnly?: boolean;
  }>[];
}

/** @hime5 dorvelin-gallery.day-groups.open-days */
const OPEN = [
  { value: "mon", label: "Monday" },
  { value: "tue", label: "Tuesday" },
] as const;

/** @hime5 dorvelin-gallery.day-groups.locked-days */
const LOCKED = [
  { value: "mon", label: "Monday", disabled: true },
  { value: "tue", label: "Tuesday" },
  { value: "wed", label: "Wednesday", disabled: true },
] as const;

/** @hime5 dorvelin-gallery.day-groups.kept-days */
const KEPT = [
  { value: "mon", label: "Monday", readOnly: true },
  { value: "tue", label: "Tuesday" },
] as const;

const toggles = ({ chosen, multiple, items: days }: Days): ReturnType<typeof scene> =>
  scene({
    init: { value: chosen },
    view: (html, { value }, set) =>
      ToggleGroup(html, {
        props: { value, items: days, multiple },
        onEmit: (event) => set({ value: [...event.value] }),
        view: ({ root, item }) => {
          const items = pipe(
            days,
            Arr.map((day) => item({ element: html.button.children(day.label), value: day.value })),
          );
          return root(html.div.attr("aria-label", "Shown days").children(...items));
        },
      }),
  });

const boxes = ({ chosen, items: days, refused }: Days): ReturnType<typeof scene> =>
  scene({
    init: { value: chosen },
    view: (html, { value }, set) =>
      CheckboxGroup(html, {
        props: { value },
        onEmit: { Updated: (event) => set({ value: [...event.value] }) },
        view: ({ root }) =>
          Field(html, {
            props: { invalid: refused },
            view: (field) => {
              const items = pipe(
                days,
                Arr.map(({ value: day, label, disabled, readOnly }) => {
                  const box = Checkbox(html, {
                    key: day,
                    props: { value: day, disabled, readOnly },
                    view: (parts) => parts.root(field.member(html.button)),
                  });
                  return html.label.children(box, label);
                }),
              );
              const legend = field.legend(html.div).children("Open days");
              const shown = pipe(
                Arr.fromNullishOr(field.error(html.div)),
                Arr.map((error) => error.children("Pick two days")),
              );
              const group = root(field.group(html.div)).children(legend, ...items);
              return field.root(html.div).children(group, ...shown);
            },
          }),
      }),
  });

const sections = ({ chosen, multiple, items: days }: Days): ReturnType<typeof scene> =>
  scene({
    init: { value: chosen },
    view: (html, { value }, set) =>
      Accordion(html, {
        props: { value, multiple },
        onEmit: { Toggled: (event) => set({ value: [...event.value] }) },
        view: ({ root }) => {
          const items = pipe(
            days,
            Arr.map(({ value: day, label, disabled }, index) =>
              AccordionItem(html, {
                key: day,
                props: { value: day, index, disabled },
                view: (item) => {
                  const trigger = item.trigger(html.button.children(label));
                  const header = item.header(html.h3.children(trigger));
                  const panel = item.panel(html.div.children("Open"));
                  return item.root(html.div).children(header, panel);
                },
              }),
            ),
          );
          return root(html.div.children(...items));
        },
      }),
  });

/** @hime5 dorvelin-gallery.day-groups.locked */
const LOCKED_DAYS = { chosen: valuesIn("mon"), multiple: true, items: LOCKED };

/** @hime5 dorvelin-gallery.day-groups */
export const DAY_GROUPS = {
  toggleGroup: toggles({ chosen: valuesIn("mon"), multiple: false, items: OPEN }),
  checkboxGroup: boxes({ chosen: [], multiple: true, items: OPEN }),
  accordion: sections({ chosen: valuesIn("mon"), multiple: false, items: OPEN }),
  keptBoxes: boxes({ chosen: valuesIn("mon"), multiple: true, items: KEPT }),
  refusedBoxes: boxes({ chosen: valuesIn("mon"), multiple: true, refused: true, items: OPEN }),
  lockedToggles: toggles(LOCKED_DAYS),
  lockedBoxes: boxes(LOCKED_DAYS),
  lockedSections: sections(LOCKED_DAYS),
} as const;
