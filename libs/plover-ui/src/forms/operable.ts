import { describeElement, performs } from "@r_masseater/dorvelin/agent";
import { Array as Arr, Result, Schema, pipe } from "effect";

/** @hime5 plover.operable.typable */
type Typable = HTMLSelectElement | HTMLTextAreaElement;

const isTypable = (element: object): element is Typable =>
  element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement;

/** @hime5 plover.operable.closed-option */
const CLOSED_OPTION = "option:disabled, optgroup:disabled > option";

const choicesOf = (
  element: Element,
): readonly Readonly<{ value: string; label: string; disabled: boolean }>[] => {
  if (!(element instanceof HTMLSelectElement)) {
    return [];
  }
  return pipe(
    Arr.fromIterable(element.options),
    Arr.map((option) => ({
      value: option.value,
      label: option.label,
      disabled: option.matches(CLOSED_OPTION),
    })),
  );
};

const isRefused = (element: Element, value: string): boolean => {
  const isOffered = pipe(
    choicesOf(element),
    Arr.some((choice) => choice.value === value && !choice.disabled),
  );
  return element instanceof HTMLSelectElement && !isOffered;
};

const typedInto = (element: Element, value: string): Result.Result<string, string> => {
  if (isRefused(element, value)) {
    return Result.fail("this control does not offer the value");
  }
  if (!isTypable(element)) {
    return Result.fail("this control takes no text");
  }
  element.value = value;
  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
  return Result.succeed(value);
};

const stateOf = (element: Element): { readonly value?: string; readonly disabled?: boolean } => {
  if (!isTypable(element)) {
    return {};
  }
  const { value, disabled } = element;
  return { value, disabled };
};

/** @internal */
export const operable = <Make extends object>(kind: string, make: Make): Make =>
  describeElement(
    make,
    {
      kind,
      anchors: [],
      handler: "onUpdate",
      face: (_props: object, element) => ({ ...stateOf(element), options: choicesOf(element) }),
      actions: { set: performs("Replace the value.", Schema.String, typedInto) },
    },
    () => ({}),
  );
