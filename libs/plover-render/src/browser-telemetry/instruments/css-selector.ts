import { Array as Arr, Option, pipe } from "effect";

/** @hime5 plover.css-selector.only-entry */
const ONLY_ENTRY = 1;

/** @hime5 plover.css-selector.place-step */
const PLACE_STEP = 1;

const uniqueId = (element: Element): Option.Option<string> =>
  pipe(
    Option.fromNullishOr(element.getAttribute("id")),
    Option.filter((id) => id !== ""),
    Option.map((id) => `#${CSS.escape(id)}`),
    Option.filter(
      (selector) => element.ownerDocument.querySelectorAll(selector).length === ONLY_ENTRY,
    ),
  );

const isAlike =
  (element: Element) =>
  (sibling: Element): boolean =>
    sibling !== element &&
    sibling.localName === element.localName &&
    pipe(
      [...element.classList],
      Arr.every((name) => sibling.classList.contains(name)),
    );

const placeOf = (element: Element): string => {
  const siblings = Option.match(Option.fromNullishOr(element.parentElement), {
    onNone: (): readonly Element[] => [],
    onSome: ({ children }) => [...children],
  });
  if (!pipe(siblings, Arr.some(isAlike(element)))) {
    return "";
  }
  return `:nth-child(${siblings.indexOf(element) + PLACE_STEP})`;
};

const classesOf = ({ classList }: Element): string =>
  pipe(
    [...classList],
    Arr.map((name) => `.${CSS.escape(name)}`),
    Arr.join(""),
  );

/** @internal */
export const cssSelectorOf = (element: Element): string =>
  pipe(
    uniqueId(element),
    Option.getOrElse(() => {
      const own = `${element.localName}${classesOf(element)}${placeOf(element)}`;
      return Option.match(Option.fromNullishOr(element.parentElement), {
        onNone: () => own,
        onSome: (parent) => `${cssSelectorOf(parent)} > ${own}`,
      });
    }),
  );
