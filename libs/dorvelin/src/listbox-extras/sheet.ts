import { Array as Arr, Option, Predicate, Schema, pipe } from "effect";
import type { Subscription } from "effect/ui";
import { HtmlSubscription } from "effect/ui/html";

/**
 * @hime5 dorvelin.listbox-extras.show-sheet-fields
 * @internal
 */
export const SheetFields = { sheet: Schema.optional(Schema.String) };

/** @hime5 dorvelin.listbox-extras.show-sheet-style */
const SHEET_STYLE = "position:fixed;inset:auto 0 0 0;width:auto;max-width:none;margin:0";

/** @hime5 dorvelin.listbox-extras.show-sheet-styled */
interface Styled<Self> {
  readonly attrs: (attributes: {
    readonly "data-sheet"?: string | undefined;
    readonly style?: string | undefined;
  }) => Self;
}

/** @internal */
export const asSheet = <Element extends Styled<Element>>(
  element: Element,
  sheet: boolean,
): Element => {
  if (!sheet) {
    return element;
  }
  return element.attrs({ "data-sheet": "", style: SHEET_STYLE });
};

/** @internal */
export const sheetChanges = <Msg>(
  query: string | undefined,
  matched: (matches: boolean) => Msg,
): readonly Subscription.Subscription<Msg>[] =>
  pipe(
    Option.liftPredicate(query, Predicate.isNotUndefined),
    Option.map((media) => HtmlSubscription.onMediaQuery(media, matched)),
    Option.match({ onNone: () => Arr.empty(), onSome: Arr.of }),
  );
