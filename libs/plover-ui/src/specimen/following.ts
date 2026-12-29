import { waterfallEvents } from "@r_masseater/dorvelin";
import { verbatim } from "@r_masseater/plover-model/i18n";
import { Array as Arr, DateTime, Option, pipe } from "effect";

import {
  CalendarMonths,
  DateRangePicker,
  DateTimeField,
  EventTimeline,
  Pagination,
  Stepper,
  Waterfall,
} from "#/draw-parts/index.ts";

import { opened, set } from "./part-state.ts";
import type { Drawing } from "./part-state.ts";
import { twist } from "./twist.ts";

/** @hime5 plover.specimen.pages */
const PAGES = 12;

const pages: Drawing = (html, { page }) =>
  Pagination(html, {
    props: { page, pages: PAGES, href: (to) => `#page-${to}` },
    onEmit: { Requested: (asked) => set({ page: asked.page }) },
    view: ({ root, items, link, gap, button, previousPage, nextPage }) =>
      root(html.nav).children(
        button(html.button, previousPage).children(verbatim("Previous")),
        ...pipe(
          items,
          Arr.map((item) => {
            if (item.kind === "gap") {
              return gap(html.span).children("…");
            }
            return link(html.a, item.page).children(verbatim(String(item.page)));
          }),
        ),
        button(html.button, nextPage).children(verbatim("Next")),
      ),
  });

/** @hime5 plover.specimen.steps */
const STEPS = [
  { value: "cart", label: "Cart", done: true },
  { value: "address", label: "Address" },
  { value: "pay", label: "Pay" },
] as const;

const steps: Drawing = (html, state) =>
  Stepper(html, {
    props: { steps: STEPS, value: state.step, linear: true, label: "Checkout" },
    onEmit: { Requested: ({ value }) => set({ step: value }) },
    view: ({ root, step, trigger, panel }) => {
      const drawn = pipe(
        STEPS,
        Arr.map(({ value, label }) => {
          const button = trigger(html.button, value).children(verbatim(label));
          return step(html.li, value).children(button);
        }),
      );
      const panels = pipe(
        STEPS,
        Arr.map(({ value, label }) => panel(html.div, value).children(verbatim(label))),
      );
      return html.div.children(root(html.ol).children(drawn), ...panels);
    },
  });

/** @hime5 plover.specimen.happenings */
const HAPPENINGS = [
  { value: "made", label: "Order made" },
  { value: "sent", label: "Order sent" },
] as const;

const order: Drawing = (html) =>
  EventTimeline(html, {
    props: { items: HAPPENINGS, label: "Order", feed: true },
    view: ({ root, item, label, connector }) =>
      root(html.div).children(
        pipe(
          HAPPENINGS,
          Arr.map(({ value, label: text }) =>
            item(html.div, value).children(
              connector(html.span),
              label(html.span, value).children(verbatim(text)),
            ),
          ),
        ),
      ),
  });

/** @hime5 plover.specimen.spans */
const SPANS = [
  { id: "request", label: "request", start: 0, end: 100 },
  { id: "query", label: "query", start: 10, end: 60, parent: "request" },
  { id: "render", label: "render", start: 60, end: 95, parent: "request" },
] as const;

const trace: Drawing = (html, { span, spans }) =>
  Waterfall(html, {
    props: { spans: SPANS, expanded: spans, value: span, label: "Trace" },
    onEmit: (event) =>
      waterfallEvents().match(event, {
        Toggled: ({ value, open }) =>
          set({
            spans: pipe(
              [value],
              Arr.filter(() => open),
            ),
          }),
        Picked: ({ value }) => set({ span: value }),
      }),
    view: (parts) => {
      const rows = pipe(
        parts.rows,
        Arr.map(({ value, label, branch, open }) => {
          const mark = html.span.children(twist(branch, open));
          return parts
            .row(html.div, value)
            .children(parts.toggle(mark, value), verbatim(label), parts.bar(html.span, value));
        }),
      );
      return parts.viewport(html.div).children(parts.root(html.div).children(rows));
    },
  });

/** @hime5 plover.specimen.today */
const TODAY = DateTime.makeUnsafe("2026-11-26T00:00:00Z");

const starts: Drawing = (html, state) =>
  DateTimeField(html, {
    props: { value: state.starts, label: "Starts", locale: "en-GB", granularity: "minute" },
    onEmit: { Committed: ({ value }) => set({ starts: value }) },
    view: ({ root, segments, segment, period }) =>
      root(html.div).children(
        pipe(
          segments,
          Arr.map((item) => {
            if (item.kind === "unit") {
              return segment(html.input, item.unit);
            }
            if (item.kind === "literal") {
              return html.span.children(verbatim(item.text));
            }
            return period(html.select);
          }),
        ),
      ),
  });

const stay: Drawing = (html, state) =>
  DateRangePicker(html, {
    props: {
      value: state.stay,
      month: state.month,
      open: state.open === "stay",
      today: TODAY,
      locale: "en-GB",
    },
    onEmit: {
      Picked: ({ start, end }) => set({ stay: { start, end }, open: "" }),
      Cleared: () => set({ stay: Option.getOrNull(Option.none()), open: "" }),
      RequestedMonth: ({ month }) => set({ month }),
      ...opened("stay"),
    },
    view: (parts) => {
      const shown = parts.root(html.div).children(CalendarMonths(html, parts));
      const popup = parts.popup(html.div.attr("aria-label", verbatim("Stay"))).children(shown);
      const placed = html.div.children(parts.positioner(html.div).children(popup));
      return html.div.children(
        parts.trigger(html.button).children(verbatim("Stay "), verbatim(parts.text)),
        parts.portal(placed),
      );
    },
  });

/**
 * @hime5 plover.specimen.following
 * @internal
 */
export const FOLLOWING = { pages, steps, order, trace, starts, stay } as const;
