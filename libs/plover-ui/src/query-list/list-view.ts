import { otherWay } from "@r_masseater/plover-model/sort-order";
import { Array as Arr, Option, Schema, pipe } from "effect";
import { Html } from "effect/ui/html";

import { changedIn, validated } from "#/argument-fields/index.ts";
import { Stack } from "#/layout/index.ts";

import { ListBody } from "./list-body.ts";
import { ListColumns, ListFilters } from "./list-controls.ts";
import { ListEvents, ListMessage, ListModel } from "./list-message.ts";
import { ListSpecSchema } from "./list-spec.ts";
import { filterPatch, searched } from "./search-patch.ts";

/**
 * @hime5 plover.query-list.list-view
 * @internal
 */
export const ListView = Html.component({
  name: "PloverQueryList",
  props: Schema.Struct({ spec: ListSpecSchema }),
  model: ListModel,
  message: ListMessage,
  events: ListEvents,
}).make({
  init: () => ({ edits: {}, submitted: false, hidden: [] }),
  update: {
    Edited: (step, { name, text }) =>
      step.evolve({ edits: (edits) => ({ ...edits, [name]: text }) }),
    Applied: (step, { texts }) => {
      const { spec } = step.props;
      const edits = changedIn(spec.filters, { ...step.model.edits, ...texts });
      return Option.match(validated(spec.filters, edits, true).value, {
        onNone: () => step.evolve({ edits, submitted: true }),
        onSome: (filled) =>
          step
            .evolve({ edits: {}, submitted: false })
            .run(searched(spec, filterPatch(spec, filled), "push")),
      });
    },
    Cleared: (step) =>
      step
        .evolve({ edits: {}, submitted: false })
        .run(searched(step.props.spec, filterPatch(step.props.spec, {}), "push")),
    Sorted: (step, { column }) => {
      const { spec } = step.props;
      const sort = otherWay(
        Option.getOrElse(spec.sort, () => ""),
        column,
      );
      return step.run(searched(spec, { sort }, "replace"));
    },
    Showed: (step, { column, shown }) =>
      step.evolve({
        hidden: (hidden) => {
          const others = pipe(
            hidden,
            Arr.filter((name) => name !== column),
          );
          if (shown) {
            return others;
          }
          return [...others, column];
        },
      }),
    AskedMore: (step) => step.emit(ListEvents.More()),
  },
  view: (html, model) => {
    const { spec } = html.props;
    const columns = pipe(
      spec.columns,
      Arr.filter(([name]) => !Arr.contains(model.hidden, name)),
    );
    return Stack(html.div, { gap: "md" }).children(
      ...ListFilters(html, spec, model),
      ListColumns(html, spec.columns, model.hidden),
      ...ListBody(html, spec, columns),
    );
  },
});
