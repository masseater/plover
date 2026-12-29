import { Array as Arr, Option, String as Str, pipe } from "effect";

import { partsOfText, squeezed, textOf } from "./element-text.ts";
import { isGuarded } from "./marks.ts";

/** @internal */
export const nonEmpty = (text: string): Option.Option<string> =>
  Option.liftPredicate(squeezed(text), Str.isNonEmpty);

const labelText = (label: Element): string => {
  if (label.matches("[aria-hidden=true]") && !isGuarded(label)) {
    return pipe(Arr.fromIterable(label.childNodes), Arr.flatMap(partsOfText), Arr.join(" "));
  }
  return textOf(label);
};

const withId = (document: Document, id: string): readonly Element[] =>
  Arr.fromIterable(document.querySelectorAll(`#${CSS.escape(id)}`));

/** @internal */
export const byIds = (element: Element, attribute: string): Option.Option<string> =>
  pipe(
    Option.fromNullOr(element.getAttribute(attribute)),
    Option.map(Str.split(" ")),
    Option.map(Arr.flatMap((id) => withId(element.ownerDocument, id))),
    Option.map((found) => pipe(found, Arr.map(labelText), Arr.join(" "))),
    Option.flatMap(nonEmpty),
  );

/** @internal */
export const byAttribute = (element: Element, attribute: string): Option.Option<string> =>
  pipe(Option.fromNullOr(element.getAttribute(attribute)), Option.flatMap(nonEmpty));

const isLabelled = (
  element: Element,
): element is HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | HTMLButtonElement =>
  element.matches("input,textarea,select,button");

const byLabel = (element: Element): Option.Option<string> => {
  if (!isLabelled(element)) {
    return Option.none();
  }
  return pipe(
    Option.fromNullOr(element.labels),
    Option.map((labels) => pipe(Arr.fromIterable(labels), Arr.map(textOf), Arr.join(" "))),
    Option.flatMap(nonEmpty),
  );
};

/** @internal */
export const labelled = (element: Element): Option.Option<string> =>
  pipe(
    byIds(element, "aria-labelledby"),
    Option.orElse(() => byAttribute(element, "aria-label")),
    Option.orElse(() => byLabel(element)),
  );

/** @internal */
export const spokenName = (element: Element): string =>
  pipe(
    labelled(element),
    Option.getOrElse(() => textOf(element)),
  );
