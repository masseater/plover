import { Array as Arr, Predicate, Result, Schema, pipe } from "effect";

import { DropPlace } from "#/behaviors/index.ts";
import { choiceIn, choicesIn, locksOf, shownIn, togglesIn } from "#/describe-choices/index.ts";
import { describePart, sets, takes } from "#/describe-part/index.ts";
import { ONE } from "#/numbers.ts";

import { HeadlessTree } from "./headless.ts";
import { everyItem, isLeaf } from "./rows.ts";
import type { TreeItem } from "./rows.ts";
import { TreeEvents, shownRows } from "./state.ts";
import type { Props } from "./state.ts";

export { HeadlessTree } from "./headless.ts";
export { treeFromPaths } from "./rows.ts";
export type { TreeItem, TreeRow } from "./rows.ts";
export { TreeEvents, treeEvents } from "./state.ts";

/** @hime5 dorvelin.tree.names */
const Names = Schema.Array(Schema.String);

const checksOf = ({ items }: Props): readonly TreeItem[] =>
  pipe(everyItem(items), Arr.filter(isLeaf));

const pickedIn = (
  props: Props,
  values: readonly string[],
): Result.Result<typeof TreeEvents.Type, string> => {
  if (props.multiple !== true && Arr.length(values) > ONE) {
    return Result.fail("this tree takes one row");
  }
  return choicesIn(everyItem(props.items), { held: props.value ?? [], wanted: values }, (value) =>
    TreeEvents.Picked({ value }),
  );
};

/** @stability experimental */
export const Tree = describePart(HeadlessTree, {
  kind: "tree",
  anchors: ["root"],
  items: ["row"],
  face: (props, element) => ({
    ...locksOf(props),
    value: props.checked ?? props.value,
    options: shownIn(element, "row"),
  }),
  actions: {
    set: sets(
      "Check exactly these leaves, or pick these rows where the tree has no checks.",
      Names,
      (props: Props, values) => {
        if (Predicate.isUndefined(props.checked)) {
          return pickedIn(props, values);
        }
        return togglesIn(checksOf(props), { held: props.checked, wanted: values }, (checked) =>
          TreeEvents.Checked({ checked }),
        );
      },
    ),
    pick: takes("Pick rows by value, shown or not.", Names, pickedIn),
    toggle: takes(
      "Open or close a branch.",
      Schema.Struct({ value: Schema.String, open: Schema.Boolean }),
      (props: Props, { value, open }) =>
        choiceIn(
          pipe(
            shownRows(props),
            Arr.filter(({ branch }) => branch),
          ),
          value,
          () => TreeEvents.Toggled({ value, open }),
        ),
    ),
    load: takes("Load the children of a branch.", Schema.String, (props: Props, value) =>
      choiceIn(everyItem(props.items), value, () => TreeEvents.RequestedChildren({ value })),
    ),
    move: takes(
      "Move a row before, after or inside another.",
      Schema.Struct({ id: Schema.String, target: Schema.String, place: DropPlace }),
      (props: Props, move) => {
        if (props.movable !== true) {
          return Result.fail("rows of this tree cannot be moved");
        }
        const rows = everyItem(props.items);
        if (
          !pipe(
            rows,
            Arr.some(({ value }) => value === move.target),
          )
        ) {
          return Result.fail(`no option ${move.target}`);
        }
        return choiceIn(rows, move.id, () => TreeEvents.Moved(move));
      },
    ),
  },
});
