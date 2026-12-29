import { defineMessages } from "@r_masseater/plover-model/i18n";
import { Array as Arr, DateTime, pipe } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { ChevronLeft, ChevronRight } from "lucide";

import { Icon } from "#/draw-icon/index.ts";
import { styled } from "#/mark-element/index.ts";
import type { HtmlElement } from "#/mark-element/index.ts";

/**
 * @hime5 plover.design-system.calendar-months.messages
 * @internal
 */
export const calendarMessages = defineMessages({
  locales: ["en", "ja"],
  defaultLocale: "en",
  messages: {
    previous: { en: "Previous month", ja: "前の月" },
    next: { en: "Next month", ja: "次の月" },
  },
});

/** @stability experimental */
export type OnDate<Element> = Readonly<{ element: Element; date: DateTime.Utc }>;

/** @stability experimental */
export interface DrawnMonth<Msg> {
  readonly title: string;
  readonly weeks: readonly (readonly DateTime.Utc[])[];
  readonly heading: (element: HtmlElement<Msg, "h2">) => HtmlElement<Msg, "h2">;
  readonly grid: (element: HtmlElement<Msg, "table">) => HtmlElement<Msg, "table">;
  readonly cell: (on: OnDate<HtmlElement<Msg, "td">>) => HtmlElement<Msg, "td">;
  readonly day: (on: OnDate<HtmlElement<Msg, "button">>) => HtmlElement<Msg, "button">;
}

/** @stability experimental */
export interface MonthsParts<Msg> {
  readonly months: readonly DrawnMonth<Msg>[];
  readonly weekdays: readonly Readonly<{ short: string }>[];
  readonly previous: (element: HtmlElement<Msg, "button">) => HtmlElement<Msg, "button">;
  readonly next: (element: HtmlElement<Msg, "button">) => HtmlElement<Msg, "button">;
  readonly weekday: (
    on: Readonly<{ element: HtmlElement<Msg, "th">; index: number }>,
  ) => HtmlElement<Msg, "th">;
}

const weekOf = <Msg>(
  html: Html.H<Msg>,
  { cell, day }: DrawnMonth<Msg>,
  week: readonly DateTime.Utc[],
): HtmlElement<Msg, "tr"> => {
  const days = pipe(
    week,
    Arr.map((date) => {
      const text = String(DateTime.getPartUtc(date, "day"));
      const button = day({ element: styled(html.button, "calendar-day"), date }).children(text);
      return cell({ element: html.td, date }).children(button);
    }),
  );
  return html.tr.children(days);
};

const monthOf =
  <Msg>(html: Html.H<Msg>, { weekdays, weekday }: MonthsParts<Msg>) =>
  (month: DrawnMonth<Msg>): HtmlElement<Msg, "div"> => {
    const names = html.tr.children(
      pipe(
        weekdays,
        Arr.map(({ short }, index) => weekday({ element: html.th, index }).children(short)),
      ),
    );
    const weeks = pipe(
      month.weeks,
      Arr.map((week) => weekOf(html, month, week)),
    );
    const title = month.heading(styled(html.h2, "calendar-title")).children(month.title);
    const head = html.thead.children(names);
    const grid = month.grid(styled(html.table, "calendar-grid"));
    const body = html.tbody.children(weeks);
    return styled(html.div, "calendar-month").children(title, grid.children(head, body));
  };

/** @stability experimental */
export const CalendarMonths = <Msg>(
  html: Html.H<Msg>,
  parts: MonthsParts<Msg>,
): View.Content<Msg> => {
  const turn = (name: string): HtmlElement<Msg, "button"> => html.button.attr("aria-label", name);
  const previous = parts.previous(turn(calendarMessages.text("previous")));
  const next = parts.next(turn(calendarMessages.text("next")));
  const months = pipe(parts.months, Arr.map(monthOf(html, parts)));
  return styled(html.div, "calendar-months").children(
    previous.children(Icon(html, { node: ChevronLeft })),
    ...months,
    next.children(Icon(html, { node: ChevronRight })),
  );
};
