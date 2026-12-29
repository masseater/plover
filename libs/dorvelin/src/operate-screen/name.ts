import { Array as Arr, Option, String as Str, pipe } from "effect";

import { byAttribute, byIds, labelled, nonEmpty, squeezed, textOf } from "#/agent-marks/index.ts";
import { OPTION_ATTRIBUTE } from "#/describe-part/index.ts";

/** @hime5 dorvelin.operate-screen.spoken-by-content */
const NAMED_BY_CONTENT =
  "button,a,summary,label,legend,[role=button],[role=tab],[role=link],[role=menuitem],[role=option],[role=radio],[role=checkbox],[role=switch],[data-menu-context]";

/** @hime5 dorvelin.operate-screen.labelled-fields */
const FIELDS = "input,textarea,select,button,[role]";

/** @hime5 dorvelin.operate-screen.containers */
const HEADED = "h1,h2,h3,h4,h5,h6,legend";

/** @hime5 dorvelin.operate-screen.own-invalid */
const OWN_INVALID = `[aria-invalid=true]:not(:scope [${OPTION_ATTRIBUTE}] *)`;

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
    Arr.flatMap((anchor) => [anchor, ...anchor.querySelectorAll(OWN_INVALID)]),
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
