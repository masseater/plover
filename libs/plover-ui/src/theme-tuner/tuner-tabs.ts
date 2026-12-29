import type { LocalizedText } from "@r_masseater/plover-model/i18n";
import type { Space } from "@r_masseater/plover-theme/define-theme";
import { Array as Arr, Option, pipe } from "effect";
import type { View } from "effect/ui";

import { Tabs } from "#/draw-parts/index.ts";
import { Stack } from "#/layout/index.ts";

import type { TunerHtml } from "./controls.ts";
import type { TunerMsg } from "./tuner-message.ts";

interface TunerTabs<Tab extends string> {
  readonly key: string;
  readonly label: LocalizedText;
  readonly labelOf: (tab: Tab) => LocalizedText;
  readonly gap: Space;
  readonly tabs: readonly Tab[];
  readonly value: Tab;
  readonly picked: (tab: Tab) => TunerMsg;
  readonly drawn: (tab: Tab) => readonly View.Content<TunerMsg>[];
}

/** @internal */
export const tunerTabs = <Tab extends string>(
  html: TunerHtml,
  options: TunerTabs<Tab>,
): View.Content<TunerMsg> =>
  Tabs(html, {
    key: options.key,
    props: {
      value: options.value,
      tabs: pipe(
        options.tabs,
        Arr.map((value) => ({ value })),
      ),
    },
    onEmit: {
      Selected: ({ value }) =>
        pipe(
          options.tabs,
          Arr.findFirst((tab) => tab === value),
          Option.getOrElse(() => options.value),
          options.picked,
        ),
    },
    view: ({ root, list, tab, panel }) => {
      const heads = pipe(
        options.tabs,
        Arr.map((value) => tab({ element: html.button.children(options.labelOf(value)), value })),
      );
      const panels = pipe(
        options.tabs,
        Arr.map((value) => panel({ element: html.div.children(...options.drawn(value)), value })),
      );
      const row = list(html.div.attr("aria-label", options.label).children(heads));
      return root(Stack(html.div, { gap: options.gap }).children(row, panels));
    },
  });
