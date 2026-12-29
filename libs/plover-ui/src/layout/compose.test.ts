import { expect, test } from "vite-plus/test";

import { PlotCanvas } from "#/charts/index.ts";
import { SidebarItem } from "#/chrome/index.ts";

import { Badge, Series, Stack, Surface, Text } from "./layout.ts";

/** @hime5 plover.compose.test.recorded */
interface Recorded {
  readonly attributes: Readonly<Record<string, string | undefined>>;
  readonly attrs: (next: Readonly<Record<string, string | undefined>>) => Recorded;
}

const recorded = (attributes: Readonly<Record<string, string | undefined>> = {}): Recorded => ({
  attributes,
  attrs: (next) => recorded({ ...attributes, ...next }),
});

test("a part laid over another keeps the attributes the inner part set", () => {
  const badge = Badge(recorded(), { tone: "primary" });

  expect(Text(badge, { bold: true }).attributes).toStrictEqual({
    "data-slot": "badge",
    "data-tone": "primary",
    "data-text": "",
    "data-text-bold": "",
  });
});

test("a surface keeps its look under a layout part", () => {
  const surface = Surface(recorded(), { padding: "lg" });

  expect(Stack(surface, { gap: "md" }).attributes).toStrictEqual({
    "data-surface": "",
    "data-tone": "card",
    "data-padding": "lg",
    "data-slot": "stack",
    "data-gap": "md",
  });
});

test("a series mark keeps its series under text", () => {
  const series = Series(recorded(), { series: "income" });

  expect(Text(series, { size: "xs" }).attributes).toStrictEqual({
    "data-slot": "series",
    "data-series": "income",
    "data-shape": "fill",
    "data-text": "",
    "data-text-size": "xs",
  });
});

test("a sidebar item keeps its look when a tooltip names the link its trigger", () => {
  const item = SidebarItem(recorded()).attrs({ "data-slot": "tooltip-trigger" });

  expect(item.attributes).toStrictEqual({
    "data-sidebar-item": "",
    "data-slot": "tooltip-trigger",
  });
});

test("a plot canvas writes its minimum width only when one is given", () => {
  expect(PlotCanvas(recorded()).attributes).toStrictEqual({ "data-slot": "plot-canvas" });
  expect(PlotCanvas(recorded(), { min: "lg" }).attributes).toStrictEqual({
    "data-slot": "plot-canvas",
    "data-min": "lg",
  });
});
