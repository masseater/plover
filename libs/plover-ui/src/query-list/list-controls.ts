import type { LocalizedText } from "@r_masseater/plover-model/i18n";
import { Array as Arr, Match, Option, Predicate, Record as Rec, pipe } from "effect";
import type { Query, View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { argumentFields } from "#/argument-fields/index.ts";
import { Button, Checkbox, Form } from "#/draw-parts/index.ts";
import { Cluster, Disclosure, DisclosureSummary, Stack, Text } from "#/layout/index.ts";

import { ListMessage } from "./list-message.ts";
import type { ListModel } from "./list-message.ts";
import { listMessages } from "./list-messages.ts";
import type { ListSpec } from "./list-spec.ts";

type Message = typeof ListMessage.Type;

/** @internal */
export const ListFilters = (
  html: Html.H<Message>,
  { filters, filtered }: ListSpec,
  { edits, submitted }: typeof ListModel.Type,
): readonly View.Content<Message>[] => {
  if (Rec.isEmptyReadonlyRecord(filters.fields)) {
    return [];
  }
  const fields = argumentFields(html, filters, {
    edits,
    submitted,
    onEdit: (name, text) => ListMessage.Edited({ name, text }),
  });
  const clear = pipe(
    Option.liftPredicate(ListMessage.Cleared(), () => filtered),
    Option.map((onPress) =>
      Button(html, { variant: "ghost", onPress }).children(listMessages.text("clear")),
    ),
    Option.toArray,
  );
  return [
    Form(html, {
      onEmit: ({ fields: texts }) => ListMessage.Applied({ texts }),
      view: (form) =>
        Cluster(form.root(html.form), { gap: "md", align: "end" }).children(
          ...fields,
          Button(html, { props: { type: "submit" }, variant: "outline" }).children(filters.submit),
          ...clear,
        ),
    }),
  ];
};

/** @hime5 plover.query-list.fixed-columns */
const FIXED = 1;

/** @internal */
export const ListColumns = (
  html: Html.H<Message>,
  columns: ListSpec["columns"],
  hidden: readonly string[],
): View.Content<Message> => {
  const choices = pipe(
    columns,
    Arr.drop(FIXED),
    Arr.map(([name, { label }]) =>
      Checkbox(html, {
        key: name,
        props: { checked: !Arr.contains(hidden, name) },
        onEmit: {
          Toggled: ({ checked }) => ListMessage.Showed({ column: name, shown: checked }),
        },
        view: ({ root }) => html.label.children(root(html.button), label),
      }),
    ),
  );
  return Disclosure(html).children(
    DisclosureSummary(html).children(listMessages.text("columns")),
    Cluster(html.div, { gap: "md" }).children(choices),
  );
};

const moreButton = (
  html: Html.H<Message>,
  more: Query.More<unknown>,
): readonly View.Content<Message>[] => {
  const asked = Button(html, { variant: "outline", onPress: ListMessage.AskedMore() }).key("more");
  return Match.valueTags(more, {
    End: () => [],
    Available: () => [asked.children(listMessages.text("more"))],
    Loading: () => [asked.attr("aria-disabled", "true").children(listMessages.text("loading"))],
    Failed: () => [
      html.p.key("failed").attr("role", "alert").children(listMessages.text("failed")),
      asked.children(listMessages.text("again")),
    ],
  });
};

const countOf = (more: Query.More<unknown>, count: number): LocalizedText => {
  if (Predicate.isTagged(more, "End")) {
    return listMessages.text("all", { count });
  }
  return listMessages.text("shown", { count });
};

/** @internal */
export const ListMore = (
  html: Html.H<Message>,
  more: Query.More<unknown>,
  count: number,
): View.Content<Message> =>
  Stack(html.div, { gap: "sm", align: "center" }).children(
    Text(html.p.key("count").attr("role", "status"), { quiet: true }).children(
      countOf(more, count),
    ),
    ...moreButton(html, more),
  );
