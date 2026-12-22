import {
  DateField,
  DatePicker,
  Form,
  Meter,
  NumberField,
  Progress,
  TimeField,
} from "@r_masseater/dorvelin";
import { Array as Arr, DateTime, pipe } from "effect";
import type { TimeOfDay } from "effect/ui/kit";

import { stateless } from "#/flag.ts";
import { drawnMonth } from "#/gallery/month.ts";
import { scene, unheard } from "#/scene.ts";

const noDay = (): DateTime.Utc | null => stateless();

const noTime = (): TimeOfDay | null => stateless();

/** @hime5 dorvelin-gallery.today */
const TODAY = DateTime.makeUnsafe("2026-11-26T00:00:00Z");

/** @hime5 dorvelin-gallery.number-field */
const numberField = scene({
  init: { value: 3 },
  view: (html, { value }, set) =>
    NumberField(html, {
      props: { value, min: 0, max: 10 },
      onEmit: {
        Updated: (event) => set({ value: Number(event.value) }),
        Committed: unheard,
      },
      view: ({ root, input, increment, decrement }) => {
        const less = decrement({ element: html.button.children("-") });
        const more = increment({ element: html.button.children("+") });
        const field = input(html.input.attr("aria-label", "Guests"));
        return root(html.div.children(less, field, more));
      },
    }),
});

/** @hime5 dorvelin-gallery.date-field */
const dateField = scene({
  init: { value: noDay() },
  view: (html, { value }, set) =>
    DateField(html, {
      props: { value, locale: "en-GB" },
      onEmit: { Committed: ({ date }) => set({ value: date }) },
      view: ({ input }) => input(html.input.attr("aria-label", "Birthday")),
    }),
});

/** @hime5 dorvelin-gallery.time-field */
const timeField = scene({
  init: { value: noTime() },
  view: (html, { value }, set) =>
    TimeField(html, {
      props: { value, locale: "en-GB" },
      onEmit: { Committed: ({ time }) => set({ value: time }) },
      view: ({ input }) => input(html.input.attr("aria-label", "Alarm")),
    }),
});

/** @hime5 dorvelin-gallery.date-picker */
const datePicker = scene({
  init: { value: noDay(), month: TODAY, open: false },
  view: (html, state, set) =>
    DatePicker(html, {
      props: { ...state, today: TODAY, locale: "en-GB" },
      onEmit: {
        Picked: ({ date }) => set({ value: date }),
        RequestedOpen: () => set({ open: true }),
        RequestedClose: () => set({ open: false }),
        RequestedMonth: ({ month }) => set({ month }),
      },
      view: (parts) => {
        const months = pipe(
          parts.months,
          Arr.map((month) => drawnMonth(html, month)),
        );
        const root = parts.root(html.div.children(...months));
        const popup = parts.popup(html.div.attr("aria-label", "Departure").children(root));
        return html.div.children(
          parts.input(html.input.attr("aria-label", "Departure")),
          parts.trigger(html.button.children("Choose date")),
          parts.positioner(html.div.children(popup)),
        );
      },
    }),
});

/** @hime5 dorvelin-gallery.form */
const form = scene({
  init: { sent: "" },
  view: (html, { sent }, set) =>
    Form(html, {
      onEmit: { Submitted: () => set({ sent: "sent" }) },
      view: ({ root }) => {
        const button = html.button.attr("type", "submit").children("Send");
        const named = html.form.attr("aria-label", "Contact");
        return root(named.children(button, html.output.children(sent)));
      },
    }),
});

/** @hime5 dorvelin-gallery.meter */
const meter = scene({
  init: {},
  view: (html) =>
    Meter(html, {
      props: { value: 12, max: 16 },
      view: ({ root, label, track }) =>
        root(html.div).children(label(html.span).children("Storage"), track(html.div)),
    }),
});

/** @hime5 dorvelin-gallery.progress */
const progress = scene({
  init: {},
  view: (html) =>
    Progress(html, {
      props: { value: 40 },
      view: ({ root, label, track }) =>
        root(html.div).children(label(html.span).children("Uploading"), track(html.div)),
    }),
});

/** @hime5 dorvelin-gallery.kit-fields */
export const KIT_FIELDS = {
  numberField,
  dateField,
  timeField,
  datePicker,
  form,
  meter,
  progress,
} as const;
