import { traceIdOf } from "@r_masseater/plover-model/server-failures";
import { AsyncResult } from "effect/reactivity";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { FailedState, LoadingState } from "#/page-states/index.ts";

import { ListMore } from "./list-controls.ts";
import type { ListMessage } from "./list-message.ts";
import type { ListSpec } from "./list-spec.ts";
import { ListTable } from "./list-table.ts";

/** @internal */
export const ListBody = (
  html: Html.H<typeof ListMessage.Type>,
  spec: ListSpec,
  columns: ListSpec["columns"],
): readonly View.Content<typeof ListMessage.Type>[] =>
  AsyncResult.match(spec.result, {
    onInitial: () => [LoadingState(html)],
    onFailure: ({ cause }) => [FailedState(html, { traceId: traceIdOf(cause) })],
    onSuccess: ({ value: { items, more } }) => [
      ListTable(html, spec, { items, columns }),
      ListMore(html, more, items.length),
    ],
  });
