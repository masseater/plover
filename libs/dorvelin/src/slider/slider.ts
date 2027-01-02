import { Function, Array as Arr, Option, Predicate, Result, Schema, pipe } from "effect";
import { UiSchema, View } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  NumberFieldProps as KitNumberFieldProps,
  Slider as KitSlider,
  SliderEvents as KitSliderEvents,
  SliderProps as KitSliderProps,
} from "effect/ui/kit";

import { describePart, sets } from "#/describe-part/index.ts";
import { START_INDEX } from "#/numbers.ts";

import { reachable } from "./reachable.ts";

/**
 * @hime5 dorvelin.slider.props
 * @stability experimental
 */
export const SliderProps = Schema.Struct({
  ...KitSliderProps.fields,
  format: KitNumberFieldProps.fields.format,
  locale: KitNumberFieldProps.fields.locale,
});

/** @hime5 dorvelin.slider.message */
const SliderMessage = UiSchema.TaggedEnum({ Asked: { event: KitSliderEvents } });

type Props = typeof SliderProps.Type;

const valuesOf = ({ value }: Props): readonly number[] => Arr.ensure(value);

const isFormat: Predicate.Refinement<unknown, Intl.NumberFormatOptions> = (
  format,
): format is Intl.NumberFormatOptions => Predicate.isObject(format);

const numberFormat = ({ locale = [], format }: Props): Intl.NumberFormat => {
  const options = Option.getOrElse(Option.liftPredicate(format, isFormat), () => ({}));
  return new Intl.NumberFormat([...Arr.ensure(locale)], options);
};

/** @stability experimental */
export interface Thumb<Element, Input> {
  readonly element: Element;
  readonly input: Input;
  readonly index?: number | undefined;
}

const Headless = Html.component({
  name: "DorvelinSlider",
  props: SliderProps,
  model: Schema.Null,
  message: SliderMessage,
  events: KitSliderEvents,
  restore: false,
}).make({
  init: Function.constNull,
  update: { Asked: (step, { event }) => step.emit(event) },
  parts: (part) => {
    const { format: _format, locale: _locale, ...props } = part.props;
    const formatter = numberFormat(part.props);
    const texts = pipe(
      valuesOf(part.props),
      Arr.map((value) => formatter.format(value)),
    );
    const spoken = part.part("input", (element, index: number) =>
      element.attr("aria-valuetext", texts[index]),
    );
    return part.child(KitSlider, {
      props,
      onEmit: (event) => SliderMessage.Asked({ event }),
      parts: (slider) => ({
        ...slider,
        texts,
        thumb: View.wrapPart(
          slider.thumb,
          <Element extends View.PartTarget<string>, Input extends View.PartTarget<"input">>({
            element,
            index = START_INDEX,
            input,
          }: Thumb<Element, Input>): ReturnType<typeof slider.thumb<Element, Input>> =>
            slider.thumb({ element, index, input: spoken(input, index) }),
        ),
      }),
    });
  },
});

/** @stability experimental */
export const Slider = describePart(Headless, {
  kind: "slider",
  anchors: ["root"],
  face: ({ value, disabled, min, max, step }) => ({ value, disabled, min, max, step }),
  actions: {
    set: sets(
      "Set the value, or every value of a slider that has several.",
      KitSliderProps.fields.value,
      (props: Props, wanted) =>
        pipe(
          reachable(props, wanted),
          Result.map((value) => KitSliderEvents.Moved({ value })),
        ),
    ),
    commit: sets(
      "Set the value and let go of the slider, for an app that saves it then.",
      KitSliderProps.fields.value,
      (props: Props, wanted) =>
        pipe(
          reachable(props, wanted),
          Result.map((value) => KitSliderEvents.Committed({ value })),
        ),
    ),
  },
});
