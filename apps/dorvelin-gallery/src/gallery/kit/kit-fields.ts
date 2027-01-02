import {
  Button,
  DateField,
  DatePicker,
  Form,
  Meter,
  NumberField,
  Progress,
  TimeField,
} from "@r_masseater/dorvelin";
import { Function, Option, DateTime } from "effect";
import type { TimeOfDay } from "effect/ui/kit";

import { drawnMonths } from "#/gallery/month.ts";
import { opening, scene } from "#/gallery/scene.ts";

/** @hime5 dorvelin-gallery.today */
const TODAY = DateTime.makeUnsafe("2026-11-26T00:00:00Z");

/** @hime5 dorvelin-gallery.earliest-day */
const EARLIEST_DAY = DateTime.makeUnsafe("2026-11-02T00:00:00Z");

const numberField = scene({
  init: { value: 3 },
  view: (html, { value }, set) =>
    NumberField(html, {
      props: { value, min: 0, max: 10 },
      onEmit: {
        Updated: (event) => set({ value: Number(event.value) }),
        Committed: Function.constUndefined,
      },
      view: ({ root, input, increment, decrement }) => {
        const less = decrement({ element: html.button.children("-") });
        const more = increment({ element: html.button.children("+") });
        const field = input(html.input.attr("aria-label", "Guests"));
        return root(html.div.children(less, field, more));
      },
    }),
});

const dateField = scene({
  init: { value: Option.getOrNull(Option.none<DateTime.Utc>()) },
  view: (html, { value }, set) =>
    DateField(html, {
      props: { value, locale: "en-GB" },
      onEmit: { Committed: ({ date }) => set({ value: date }) },
      view: ({ input }) => input(html.input.attr("aria-label", "Birthday")),
    }),
});

const timeField = scene({
  init: { value: Option.getOrNull(Option.none<TimeOfDay>()) },
  view: (html, { value }, set) =>
    TimeField(html, {
      props: { value, locale: "en-GB" },
      onEmit: { Committed: ({ time }) => set({ value: time }) },
      view: ({ input }) => input(html.input.attr("aria-label", "Alarm")),
    }),
});

const datePicker = scene({
  init: { value: Option.getOrNull(Option.none<DateTime.Utc>()), month: TODAY, open: false },
  view: (html, state, set) =>
    DatePicker(html, {
      props: { ...state, today: TODAY, min: EARLIEST_DAY, locale: "en-GB" },
      onEmit: {
        Picked: ({ date }) => set({ value: date }),
        ...opening(set),
        RequestedMonth: ({ month }) => set({ month }),
      },
      view: (parts) => {
        const root = parts.root(drawnMonths(html, parts.months));
        const popup = parts.popup(html.div.attr("aria-label", "Departure").children(root));
        return html.div.children(
          parts.input(html.input.attr("aria-label", "Departure")),
          parts.trigger(html.button.children("Choose date")),
          parts.positioner(html.div.children(popup)),
        );
      },
    }),
});

const form = scene({
  init: { sent: "" },
  view: (html, { sent }, set) =>
    Form(html, {
      onEmit: { Submitted: () => set({ sent: "sent" }) },
      view: ({ root }) => {
        const button = Button(html).attr("type", "submit").children("Send");
        const named = html.form.attr("aria-label", "Contact");
        return root(named.children(button, html.output.children(sent)));
      },
    }),
});

const meter = scene({
  init: {},
  view: (html) =>
    Meter(html, {
      props: { value: 12, max: 16 },
      view: ({ root, label, track }) =>
        root(html.div).children(label(html.span).children("Storage"), track(html.div)),
    }),
});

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
