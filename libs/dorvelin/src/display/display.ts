import { Array as Arr, Option, Result, Schema, pipe } from "effect";
import {
  Meter as KitMeter,
  NavigationLinks as KitNavigationLinks,
  Progress as KitProgress,
  VirtualGrid as KitVirtualGrid,
  VirtualList as KitVirtualList,
} from "effect/ui/kit";

import { describePart, performs } from "#/describe-part/index.ts";

/** @stability experimental */
export const Meter = describePart(KitMeter, {
  kind: "meter",
  anchors: ["root"],
  face: ({ value, min, max, valueText }) => ({ value, min, max, text: valueText }),
  actions: {},
});

/** @stability experimental */
export const Progress = describePart(KitProgress, {
  kind: "progress",
  anchors: ["root"],
  face: ({ value, min, max, valueText }) => ({ value, min, max, text: valueText }),
  actions: {},
});

/**
 * @hime5 dorvelin.display.scrolls
 * @internal
 */
export const scrolls = performs(
  "Scroll to a place, in pixels from the top and the left.",
  Schema.Struct({ top: Schema.optional(Schema.Finite), left: Schema.optional(Schema.Finite) }),
  (element, { top = element.scrollTop, left = element.scrollLeft }) => {
    element.scrollTo({ top, left, behavior: "instant" });
    return Result.succeed(element);
  },
);

/** @stability experimental */
export const VirtualList = describePart(KitVirtualList, {
  kind: "virtual-list",
  anchors: ["viewport"],
  face: (props, element) => ({ value: { top: element.scrollTop, items: props.count } }),
  actions: { scroll: scrolls },
});

/** @stability experimental */
export const VirtualGrid = describePart(KitVirtualGrid, {
  kind: "virtual-grid",
  anchors: ["viewport"],
  face: (_props, element) => ({ value: { top: element.scrollTop, left: element.scrollLeft } }),
  actions: { scroll: scrolls },
});

/** @stability experimental */
export const NavigationLinks = describePart(KitNavigationLinks, {
  kind: "navigation-links",
  anchors: ["root"],
  face: (_props, element) => ({
    options: pipe(
      Arr.fromIterable(element.querySelectorAll("a[href]")),
      Arr.map((link) => ({
        value: link.getAttribute("href") ?? "",
        label: link.textContent,
        group: pipe(
          Option.fromNullOr(link.getAttribute("aria-current")),
          Option.map(() => "current"),
          Option.getOrUndefined,
        ),
      })),
    ),
  }),
  actions: {
    follow: performs("Follow one link.", Schema.String, (element, value) =>
      pipe(
        element.querySelector<HTMLElement>(`a[href="${CSS.escape(value)}"]`),
        Option.fromNullOr,
        Result.fromOption(() => `no link ${value}`),
        Result.map((link) => {
          link.click();
          return link;
        }),
      ),
    ),
  },
});
