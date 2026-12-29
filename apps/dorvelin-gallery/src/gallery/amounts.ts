import { DateTimeField, Rating, SegmentedControl, Slider } from "@r_masseater/dorvelin";
import { InlineEdit, inlineEditEvents } from "@r_masseater/dorvelin/behaviors";
import { Array as Arr, pipe } from "effect";
import type { DateTime } from "effect";
import { SliderEvents } from "effect/ui/kit";

import { stateless } from "#/flag.ts";
import { scene, unheard } from "#/scene.ts";

/** @hime5 dorvelin-gallery.half */
const HALF = 0.5;

const starred = (value: number | null): number | null => value;

const unset = (): DateTime.Utc | null => stateless();

/** @hime5 dorvelin-gallery.rating */
const rating = scene({
  init: { value: starred(HALF) },
  view: (html, { value }, set) =>
    Rating(html, {
      props: { value, step: HALF, clearable: true, label: "Stars" },
      onEmit: { Picked: (star) => set({ value: star.value }) },
      view: ({ root, star, stars, shown }) => {
        const drawn = pipe(
          stars,
          Arr.map((place) => star(html.span.children("*"), place)),
        );
        return html.div.children(
          root(html.div.children(...drawn)),
          html.output.children(String(shown)),
        );
      },
    }),
});

/** @hime5 dorvelin-gallery.segments */
const SEGMENTS = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "year", label: "Year" },
] as const;

/** @hime5 dorvelin-gallery.segmented */
const segmented = scene({
  init: { value: "day" },
  view: (html, { value }, set) =>
    SegmentedControl(html, {
      props: { value, items: SEGMENTS },
      onEmit: { Picked: (star) => set({ value: star.value }) },
      view: ({ root, segment, indicator }) => {
        const drawn = pipe(
          SEGMENTS,
          Arr.map((item) =>
            segment({ element: html.button.children(item.label), value: item.value }),
          ),
        );
        const group = html.div.attr("aria-label", "Span");
        return root(group.children(indicator(html.span), ...drawn));
      },
    }),
});

/** @hime5 dorvelin-gallery.date-time */
const dateTime = scene({
  init: { value: unset() },
  view: (html, { value }, set) =>
    DateTimeField(html, {
      props: { value, label: "Starts", locale: "en-GB", granularity: "minute" },
      onEmit: { Committed: (kept) => set({ value: kept.value }) },
      view: ({ root, segments, segment }) => {
        const drawn = pipe(
          segments,
          Arr.map((item) => {
            if (item.kind === "unit") {
              return segment(html.input, item.unit);
            }
            return html.span.children("/");
          }),
        );
        const field = root(html.div.children(...drawn));
        return html.div.children(field, html.output.children(String(value)));
      },
    }),
});

/** @hime5 dorvelin-gallery.slider */
const slider = scene({
  init: { value: 0.4 },
  view: (html, { value }, set) =>
    Slider(html, {
      props: { value, min: 0, max: 1, step: 0.1, format: { style: "percent" }, locale: "en" },
      onEmit: (event) =>
        SliderEvents.matchOrElse(
          event,
          { Moved: (moved) => set({ value: Number(moved.value) }) },
          unheard,
        ),
      view: (parts) => {
        const track = parts.track(html.div.children(parts.indicator(html.div)));
        const input = html.input.attr("aria-label", "Volume");
        const thumb = parts.thumb({ element: html.div, input });
        const control = parts.control(html.div.children(track, thumb));
        return parts.root(html.div.children(control, html.output.children(...parts.texts)));
      },
    }),
});

/** @hime5 dorvelin-gallery.inline-edit */
const inlineEdit = scene({
  init: { value: "Title", editing: false },
  view: (html, { value, editing }, set) =>
    InlineEdit(html, {
      props: { value, editing },
      onEmit: (event) =>
        inlineEditEvents().match(event, {
          RequestedEdit: () => set({ editing: true }),
          Committed: (kept) => set({ value: kept.value || value, editing: kept.value === "" }),
          Cancelled: () => set({ editing: false }),
        }),
      view: (parts) => {
        const field = parts.input(html.input.attr("aria-label", "Title"));
        const shown = pipe(
          Arr.of(field),
          Arr.filter(() => editing),
        );
        const rename = html.button
          .on("click", set({ value: "Renamed", editing: true }))
          .children("Rename");
        return html.div.children(parts.display(html.button.children(value)), rename, ...shown);
      },
    }),
});

/** @hime5 dorvelin-gallery.amounts */
export const AMOUNTS = { rating, segmented, dateTime, slider, inlineEdit } as const;
