import type { LocalizedText } from "@r_masseater/plover-model/i18n";
import { verbatim } from "@r_masseater/plover-model/i18n";
import { Array as Arr, Option, Predicate, pipe } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { SliderEvents } from "effect/ui/kit";

import { SegmentedControl, Slider } from "#/draw-parts/index.ts";
import { NativeSelect, SelectOption } from "#/forms/index.ts";
import { Stack, Text } from "#/layout/index.ts";

import { TunerMessage } from "./tuner-message.ts";
import type { TunerMsg } from "./tuner-message.ts";

/**
 * @internal
 * @hime5 plover.plover-ui.src.theme-tuner.controls.tuner-html
 */
export type TunerHtml = Html.H<TunerMsg>;

/**
 * @stability experimental
 */
export interface Choice<Value extends string> {
  readonly value: Value;
  readonly label: LocalizedText;
}

/** @hime5 plover.theme-tuner.no-value */
const NO_VALUE = 0;

const numberOf = (value: number | readonly number[]): number => {
  if (Predicate.isNumber(value)) {
    return value;
  }
  return Option.getOrElse(Arr.head(value), () => NO_VALUE);
};

/** @hime5 plover.theme-tuner.dial */
interface Dial {
  readonly key: string;
  readonly label: LocalizedText;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly moved: (value: number) => TunerMsg;
}

/** @internal */
export const dial = (html: TunerHtml, options: Dial): View.Content<TunerMsg> =>
  Slider(html, {
    key: options.key,
    props: { value: options.value, min: options.min, max: options.max, step: options.step },
    onEmit: (event) =>
      SliderEvents.match(event, {
        Moved: ({ value }) => options.moved(numberOf(value)),
        Committed: () => TunerMessage.Settled(),
      }),
    view: (parts) => {
      const fill = parts.indicator(html.div);
      const track = parts.track(html.div.children(fill));
      const input = html.input.attr("aria-label", options.label);
      const thumb = parts.thumb({ element: html.div, input });
      const control = parts.control(html.div.children(track, thumb));
      const named = Text(html.span, { size: "sm" }).children(options.label, verbatim(" "));
      const shown = Text(html.output, { size: "sm", mono: true }).children(...parts.texts);
      return parts.root(Stack(html.div, { gap: "xs" }).children(named, shown, control));
    },
  });

interface Listed<Value extends string> {
  readonly label: LocalizedText;
  readonly value: Value;
  readonly choices: readonly Choice<Value>[];
  readonly picked: (value: Value) => TunerMsg;
}

interface Segments<Value extends string> extends Listed<Value> {
  readonly key: string;
}

const pickedOf =
  <Value extends string>(choices: readonly Choice<Value>[], picked: (value: Value) => TunerMsg) =>
  (value: string): TunerMsg =>
    pipe(
      choices,
      Arr.findFirst((choice) => choice.value === value),
      Option.match({
        onNone: () => TunerMessage.Settled(),
        onSome: (found) => picked(found.value),
      }),
    );

/** @internal */
export const segments = <Value extends string>(
  html: TunerHtml,
  options: Segments<Value>,
): View.Content<TunerMsg> => {
  const items = pipe(
    options.choices,
    Arr.map(({ value }) => ({ value })),
  );
  const chosen = pickedOf(options.choices, options.picked);
  const named = Text(html.span, { size: "sm" }).children(options.label);
  return Stack(html.div, { gap: "xs" }).children(
    named,
    SegmentedControl(html, {
      key: options.key,
      props: { value: options.value, items },
      onEmit: { Picked: ({ value }) => chosen(value) },
      view: ({ root, segment, indicator }) => {
        const each = pipe(
          options.choices,
          Arr.map(({ value, label }) => segment({ element: html.button, value }).children(label)),
        );
        return root(html.div.attr("aria-label", options.label)).children(
          indicator(html.span),
          each,
        );
      },
    }),
  );
};

/** @internal */
export const listed = <Value extends string>(
  html: TunerHtml,
  options: Listed<Value>,
): View.Content<TunerMsg> => {
  const chosen = pickedOf(options.choices, options.picked);
  const each = pipe(
    options.choices,
    Arr.map(({ value, label }) => SelectOption(html, { value }).key(value).children(label)),
  );
  const named = Text(html.span, { size: "sm" }).children(options.label);
  const select = NativeSelect(html, { label: options.label })
    .value(options.value)
    .on("change", ({ value }) => chosen(value))
    .children(each);
  return Stack(html.div, { gap: "xs" }).children(named, select);
};
