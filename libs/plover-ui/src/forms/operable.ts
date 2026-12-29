import { describeElement, performs } from "@r_masseater/dorvelin/agent";
import { Array as Arr, Result, Schema, pipe } from "effect";

/** @hime5 plover.operable.typable */
type Typable = HTMLSelectElement | HTMLTextAreaElement;

const isTypable = (element: object): element is Typable =>
  element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement;

const typedInto = (element: Element, value: string): Result.Result<string, string> => {
  if (!isTypable(element)) {
    return Result.fail("this control takes no text");
  }
  element.value = value;
  if (element.value !== value) {
    return Result.fail("this control does not offer the value");
  }
  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
  return Result.succeed(value);
};

const choicesOf = (
  element: Element,
): readonly { readonly value: string; readonly label: string }[] => {
  if (!(element instanceof HTMLSelectElement)) {
    return [];
  }
  return pipe(
    Arr.fromIterable(element.options),
    Arr.map(({ value, label }) => ({ value, label })),
  );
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
