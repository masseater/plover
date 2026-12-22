import { Array as Arr, Option, String as Str, pipe } from "effect";

import { OPTION_ATTRIBUTE } from "#/describe-part/index.ts";

import { isGuarded, isUnspoken } from "./marks.ts";

/** @hime5 dorvelin.operate-screen.spaces */
const SPACES = /\s+/gu;

/** @hime5 dorvelin.operate-screen.spoken-by-content */
const NAMED_BY_CONTENT =
  "button,a,summary,label,legend,[role=button],[role=tab],[role=link],[role=menuitem],[role=option],[role=radio],[role=checkbox],[role=switch],[data-menu-context]";

/** @hime5 dorvelin.operate-screen.labelled-fields */
const FIELDS = "input,textarea,select,button,[role]";

/** @hime5 dorvelin.operate-screen.containers */
const HEADED = "h1,h2,h3,h4,h5,h6,legend";

const squeezed = (text: string): string => Str.trim(Str.replaceAll(text, SPACES, " "));

const nonEmpty = (text: string): Option.Option<string> =>
  Option.liftPredicate(squeezed(text), Str.isNonEmpty);

const partsOfText = (node: Node): readonly string[] => {
  if (node instanceof Element && isUnspoken(node)) {
    return [];
  }
  if (node instanceof Text) {
    return [node.data];
  }
  return pipe(Arr.fromIterable(node.childNodes), Arr.flatMap(partsOfText));
};

/** @internal */
export const textOf = (element: Element): string => squeezed(Arr.join(partsOfText(element), " "));

const labelText = (label: Element): string => {
  if (label.matches("[aria-hidden=true]") && !isGuarded(label)) {
    return pipe(Arr.fromIterable(label.childNodes), Arr.flatMap(partsOfText), Arr.join(" "));
  }
  return textOf(label);
};

const withId = (document: Document, id: string): readonly Element[] =>
  Arr.fromIterable(document.querySelectorAll(`#${CSS.escape(id)}`));

const byIds = (element: Element, attribute: string): Option.Option<string> =>
  pipe(
    Option.fromNullOr(element.getAttribute(attribute)),
    Option.map(Str.split(" ")),
    Option.map(Arr.flatMap((id) => withId(element.ownerDocument, id))),
    Option.map((found) => pipe(found, Arr.map(labelText), Arr.join(" "))),
    Option.flatMap(nonEmpty),
  );

const byAttribute = (element: Element, attribute: string): Option.Option<string> =>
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

const labelled = (element: Element): Option.Option<string> =>
  pipe(
    byIds(element, "aria-labelledby"),
    Option.orElse(() => byAttribute(element, "aria-label")),
    Option.orElse(() => byLabel(element)),
  );

const byContent = (element: Element): Option.Option<string> =>
  pipe(
    Option.liftPredicate(element, (named) => named.matches(NAMED_BY_CONTENT)),
    Option.flatMap((named) => nonEmpty(textOf(named))),
  );

const firstOf = <Value>(
  elements: readonly Element[],
  read: (element: Element) => Option.Option<Value>,
): Option.Option<Value> => Arr.findFirst(elements, read);

const inside = (element: Element, selector: string): readonly Element[] =>
  pipe(
    Arr.fromIterable(element.querySelectorAll(selector)),
    Arr.filter((field) => !element.contains(field.closest(`[${OPTION_ATTRIBUTE}]`))),
  );

const outerLabel = (element: Element): Option.Option<string> =>
  pipe(
    Option.fromNullOr(element.closest("fieldset,[role=group],[role=radiogroup],label")),
    Option.flatMap((outer) =>
      pipe(
        labelled(outer),
        Option.orElse(() =>
          firstOf(Arr.fromIterable(outer.querySelectorAll("legend")), (legend) =>
            nonEmpty(textOf(legend)),
          ),
        ),
        Option.orElse(() => Option.filter(nonEmpty(textOf(outer)), () => outer.matches("label"))),
      ),
    ),
  );

/** @internal */
export const nameOf = (anchors: readonly Element[]): string =>
  pipe(
    firstOf(anchors, labelled),
    Option.orElse(() => firstOf(anchors, byContent)),
    Option.orElse(() => firstOf(anchors, (anchor) => firstOf(inside(anchor, FIELDS), labelled))),
    Option.orElse(() => firstOf(anchors, outerLabel)),
    Option.orElse(() => firstOf(anchors, (anchor) => byAttribute(anchor, "title"))),
    Option.orElse(() => firstOf(anchors, (anchor) => byAttribute(anchor, "placeholder"))),
    Option.orElse(() =>
      firstOf(anchors, (anchor) =>
        firstOf(inside(anchor, HEADED), (heading) => nonEmpty(textOf(heading))),
      ),
    ),
    Option.getOrElse(() => ""),
  );

/** @internal */
export const errorOf = (anchors: readonly Element[]): Option.Option<string> =>
  pipe(
    anchors,
    Arr.flatMap((anchor) => [anchor, ...inside(anchor, "[aria-invalid=true]")]),
    Arr.filter((field) => field.matches("[aria-invalid=true]")),
    Arr.head,
    Option.map((field) =>
      pipe(
        byIds(field, "aria-errormessage"),
        Option.orElse(() => byIds(field, "aria-describedby")),
        Option.getOrElse(() => "invalid"),
      ),
    ),
  );

/** @internal */
export const placeNameOf = (element: Element): string =>
  pipe(
    labelled(element),
    Option.orElse(() => firstOf(inside(element, HEADED), (heading) => nonEmpty(textOf(heading)))),
    Option.getOrElse(() => textOf(element)),
  );

/** @internal */
export const folded = (text: string): string =>
  Str.toLowerCase(squeezed(Str.normalize("NFKC")(text)));
