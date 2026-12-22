import { Array as Arr, DateTime, pipe } from "effect";

import { Calendar, DateRangePicker, RangeCalendar } from "#/calendar/index.ts";
import { stateless } from "#/flag.ts";
import { ZERO } from "#/numbers.ts";
import { scene } from "#/stage/scene.ts";

/** @hime5 dorvelin.stage.now */
const NOW = DateTime.makeUnsafe("2026-11-26T00:00:00Z");

/** @hime5 dorvelin.stage.stay */
interface Stay {
  readonly start: DateTime.Utc;
  readonly end: DateTime.Utc;
}

const noStay = (): Stay | null => stateless();

const dayText = (date: DateTime.Utc): string => String(DateTime.getPartUtc(date, "day"));

const cellsOf = <Cell>(
  weeks: readonly (readonly DateTime.Utc[])[],
  cell: (date: DateTime.Utc) => Cell,
): readonly (readonly Cell[])[] =>
  pipe(
    weeks,
    Arr.map((week) => pipe(week, Arr.map(cell))),
  );

const days = (given: readonly DateTime.Utc[]): readonly DateTime.Utc[] => given;

const isSunday = (day: DateTime.Utc): boolean => DateTime.getPartUtc(day, "weekDay") === ZERO;

/** @hime5 dorvelin.stage.calendar */
const calendar = scene({
  init: { value: days([NOW]), month: NOW },
  view: (html, { value, month: shown }, set) =>
    Calendar(html, {
      props: {
        value,
        month: shown,
        multiple: true,
        maxDays: 3,
        fixedWeeks: true,
        today: NOW,
        locale: "en-GB",
        isUnavailable: isSunday,
      },
      onEmit: {
        Picked: ({ dates }) => set({ value: dates }),
        RequestedMonth: ({ month }) => set({ month }),
      },
      view: (parts) => {
        const months = pipe(
          parts.months,
          Arr.map((month) => {
            const cell = (date: DateTime.Utc): ReturnType<typeof month.cell<typeof html.td>> => {
              const day = month.day({ element: html.button.children(dayText(date)), date });
              return month.cell({ element: html.td.children(day), date });
            };
            const rows = pipe(
              cellsOf(month.weeks, cell),
              Arr.map((cells) => html.tr.children(...cells)),
            );
            const title = month.heading(html.h2.children(month.title));
            return html.div.children(
              title,
              month.grid(html.table).children(html.tbody.children(...rows)),
            );
          }),
        );
        const previous = parts.previous(html.button.children("Earlier"));
        const next = parts.next(html.button.children("Later"));
        return parts.root(html.div.children(previous, next, ...months));
      },
    }),
});

/** @hime5 dorvelin.stage.range-calendar */
const rangeCalendar = scene({
  init: { value: noStay(), month: NOW },
  view: (html, { value, month: shown }, set) =>
    RangeCalendar(html, {
      props: { value, month: shown, minDays: 2, maxDays: 5, today: NOW, locale: "en-GB" },
      onEmit: {
        Picked: ({ start, end }) => set({ value: { start, end } }),
        RequestedMonth: ({ month }) => set({ month }),
      },
      view: (parts) => {
        const months = pipe(
          parts.months,
          Arr.map((month) => {
            const cell = (date: DateTime.Utc): ReturnType<typeof month.cell<typeof html.td>> => {
              const day = month.day({ element: html.button.children(dayText(date)), date });
              return month.cell({ element: html.td.children(day), date });
            };
            const rows = pipe(
              cellsOf(month.weeks, cell),
              Arr.map((cells) => html.tr.children(...cells)),
            );
            const title = month.heading(html.h2.children(month.title));
            return html.div.children(
              title,
              month.grid(html.table).children(html.tbody.children(...rows)),
            );
          }),
        );
        return parts.root(html.div.children(...months));
      },
    }),
});

/** @hime5 dorvelin.stage.date-range-picker */
const dateRangePicker = scene({
  init: { value: noStay(), month: NOW, open: false },
  view: (html, state, set) =>
    DateRangePicker(html, {
      props: { ...state, today: NOW, locale: "en-GB", name: "stay" },
      onEmit: {
        Picked: ({ start, end }) => set({ value: { start, end }, open: false }),
        Cleared: () => set({ value: noStay() }),
        RequestedMonth: ({ month }) => set({ month }),
        RequestedOpen: () => set({ open: true }),
        RequestedClose: () => set({ open: false }),
      },
      view: (parts) => {
        const months = pipe(
          parts.months,
          Arr.map((month) => {
            const cell = (date: DateTime.Utc): ReturnType<typeof month.cell<typeof html.td>> => {
              const day = month.day({ element: html.button.children(dayText(date)), date });
              return month.cell({ element: html.td.children(day), date });
            };
            const rows = pipe(
              cellsOf(month.weeks, cell),
              Arr.map((cells) => html.tr.children(...cells)),
            );
            const title = month.heading(html.h2.children(month.title));
            return html.div.children(
              title,
              month.grid(html.table).children(html.tbody.children(...rows)),
            );
          }),
        );
        const root = parts.root(html.div.children(...months));
        const popup = parts.popup(html.div.attr("aria-label", "Stay").children(root));
        const fields = [parts.field(html.input, "start"), parts.field(html.input, "end")];
        const trigger = parts.trigger(html.button.children("Stay", parts.text));
        return html.div.children(trigger, ...fields, parts.positioner(html.div.children(popup)));
      },
    }),
});

/** @hime5 dorvelin.stage.dates */
export const DATES = { calendar, rangeCalendar, dateRangePicker } as const;
