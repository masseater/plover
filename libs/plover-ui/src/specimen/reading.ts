import { verbatim } from "@r_masseater/plover-model/i18n";
import { Array as Arr, Option, pipe } from "effect";
import { AsyncResult } from "effect/reactivity";

import { Callout } from "#/callout/index.ts";
import { Stack } from "#/layout/index.ts";
import { Markdown } from "#/markdown/index.ts";
import { ListView } from "#/query-list/index.ts";

import { set } from "./part-state.ts";
import type { Drawing } from "./part-state.ts";

/** @hime5 plover.specimen.told */
const TOLD = [
  { kind: "note", said: "Orders close at five." },
  { kind: "success", said: "Every order has shipped." },
  { kind: "warning", said: "Two orders have no address." },
  { kind: "danger", said: "Deleting a shop deletes its orders." },
] as const;

/** @hime5 plover.specimen.source */
const SOURCE = `# Shipping

Parcels leave **every weekday**. See the [shipping notes](https://example.com) or [the links](#Links).

- [x] Pack the notebooks
- [ ] Print the labels

| Size | Price |
| --- | ---: |
| Small | 300 |
| Large | 900 |

\`\`\`sh
ship --today
\`\`\`
`;

const callout: Drawing = (html) =>
  Stack(html.div, { gap: "sm" }).children(
    pipe(
      TOLD,
      Arr.map(({ kind, said }) =>
        Callout(html, { kind, children: html.p.children(verbatim(said)) }).key(kind),
      ),
    ),
  );

const markdown: Drawing = (html) => Markdown(html, { source: SOURCE, level: 3 });

/** @hime5 plover.specimen.shops */
const SHOPS = ["Kyoto", "Kobe", "Nara"];

const list: Drawing = (html) =>
  ListView(html, {
    props: {
      spec: {
        result: AsyncResult.success({ items: SHOPS, pages: [], more: { _tag: "Available" } }),
        keyOf: String,
        route: { _tag: "Specimen" },
        sort: Option.none(),
        sortable: [],
        label: verbatim("Shops"),
        empty: verbatim("No shop is open."),
        columns: [
          ["shop", { label: verbatim("Shop"), cell: (_html, item) => verbatim(String(item)) }],
          [
            "letters",
            {
              label: verbatim("Letters"),
              numeric: true,
              cell: (_html, item) => verbatim(String(String(item).length)),
            },
          ],
        ],
        filters: { key: "Specimen", fields: {}, submit: verbatim("Filter"), marks: {} },
        filtered: false,
      },
    },
    onEmit: () => set({}),
  });

/**
 * @hime5 plover.specimen.reading
 * @internal
 */
export const READING = { Callout: callout, Markdown: markdown, List: list };
