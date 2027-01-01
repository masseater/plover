import { readSort } from "@r_masseater/plover-model/sort-order";
import { Array as Arr, Option, pipe } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide";

import { Icon } from "#/draw-icon/index.ts";
import { Button } from "#/draw-parts/index.ts";
import { TableHead } from "#/table/index.ts";

import { ListMessage } from "./list-message.ts";
import type { ListSpec } from "./list-spec.ts";

type Message = typeof ListMessage.Type;

type Entry = ListSpec["columns"][number];

/** @hime5 plover.query-list.directions */
const DIRECTIONS = {
  none: { said: "none", node: ChevronsUpDown },
  up: { said: "ascending", node: ArrowUp },
  down: { said: "descending", node: ArrowDown },
} as const;

const directionOf = (
  { sort }: ListSpec,
  name: string,
): (typeof DIRECTIONS)[keyof typeof DIRECTIONS] =>
  pipe(
    sort,
    Option.map((given) => readSort(given)),
    Option.filter(({ column }) => column === name),
    Option.match({
      onNone: () => DIRECTIONS.none,
      onSome: ({ descending }) => {
        if (descending) {
          return DIRECTIONS.down;
        }
        return DIRECTIONS.up;
      },
    }),
  );

/** @internal */
export const listHeading =
  (html: Html.H<Message>, spec: ListSpec) =>
  ([name, { label, numeric }]: Entry): View.Content<Message> => {
    const head = TableHead(html, { numeric }).key(name);
    if (!Arr.contains(spec.sortable, name)) {
      return head.children(label);
    }
    const { said, node } = directionOf(spec, name);
    return head.attr("aria-sort", said).children(
      Button(html, {
        variant: "ghost",
        size: "sm",
        onPress: ListMessage.Sorted({ column: name }),
      }).children(label, Icon(html, { node, size: "sm" })),
    );
  };
