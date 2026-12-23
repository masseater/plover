import { Array as Arr, Effect, Schema, pipe } from "effect";
import type { Scope } from "effect";
import { Component, Mount } from "effect/ui";

/**
 * @hime5 dorvelin.listbox-extras.sheet-fields
 * @internal
 */
export const SheetFields = { sheet: Schema.optional(Schema.String) };

/** @hime5 dorvelin.listbox-extras.never */
const NEVER = "not all";

/** @hime5 dorvelin.listbox-extras.sheet-attribute */
const SHEET = "data-sheet";

/** @hime5 dorvelin.listbox-extras.sheet-rules */
const RULES = `[${SHEET}]{position:fixed!important;inset:auto 0 0 0!important;width:auto!important;max-width:none!important;height:auto!important;max-height:85dvh!important;margin:0!important;transform:none;overflow:auto}`;

/** @hime5 dorvelin.listbox-extras.ruled */
const RULED = new WeakSet<Document>();

const ruled = (document: Document): void => {
  if (RULED.has(document)) {
    return;
  }
  RULED.add(document);
  const rules = new CSSStyleSheet();
  rules.insertRule(RULES);
  document.adoptedStyleSheets = Arr.append(document.adoptedStyleSheets, rules);
};

/** @stability experimental */
export const SheetBelow = Mount.make(
  "DorvelinSheetBelow",
  { args: SheetFields },
  (node: Element, { sheet = NEVER }): Effect.Effect<Component.Noop, never, Scope.Scope> =>
    pipe(
      Effect.acquireRelease(
        Effect.sync(() => {
          const media = matchMedia(sheet);
          const show = (): void => {
            node.toggleAttribute(SHEET, media.matches);
          };
          ruled(node.ownerDocument);
          show();
          media.addEventListener("change", show);
          return () => {
            media.removeEventListener("change", show);
          };
        }),
        (stop) => Effect.sync(stop),
      ),
      Effect.as(Component.noop),
    ),
);
