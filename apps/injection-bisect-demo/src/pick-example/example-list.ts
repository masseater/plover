import { verbatim } from "@masseater.dev/plover";
import type { LocalizedText } from "@masseater.dev/plover";
import { NativeSelect, SelectOption } from "@masseater.dev/plover/ui";
import type { HtmlElement } from "@masseater.dev/plover/ui";
import { Array as Arr, Option, pipe } from "effect";
import type { Html } from "effect/ui/html";

import { messages } from "#/config/index.ts";
import { EXAMPLES } from "#/inspection/index.ts";
import type { Example } from "#/inspection/index.ts";

const groups = (): readonly Readonly<{ kind: Example["kind"]; label: LocalizedText }>[] => [
  { kind: "injected", label: messages.text("injected") },
  { kind: "clean", label: messages.text("clean") },
];

/** @hime5 injection-bisect-demo.example-list.unpicked */
const UNPICKED = "";

const pickedOf = (text: string): string =>
  Option.match(
    Arr.findFirst(EXAMPLES, (example) => example.text === text),
    { onNone: () => UNPICKED, onSome: ({ name }) => name },
  );

const groupOf = <Msg>({
  html,
  kind,
  label,
}: Readonly<{ html: Html.H<Msg>; kind: Example["kind"]; label: LocalizedText }>): HtmlElement<
  Msg,
  "optgroup"
> =>
  html.optgroup
    .key(kind)
    .attr("label", label)
    .children(
      pipe(
        EXAMPLES,
        Arr.filter((example) => example.kind === kind),
        Arr.map(({ name }) =>
          SelectOption(html, { value: name }).key(name).children(verbatim(name)),
        ),
      ),
    );

/** @stability experimental */
export const ExampleList = <Msg>({
  html,
  text,
  onPick,
}: Readonly<{
  html: Html.H<Msg>;
  text: string;
  onPick: (name: string) => Msg;
}>): HtmlElement<Msg, "select"> =>
  NativeSelect(html)
    .attr("aria-label", messages.text("examples"))
    .value(pickedOf(text))
    .on("change", ({ value }) => onPick(value))
    .children(
      SelectOption(html, { value: UNPICKED }).disabled(true).children(messages.text("examples")),
      pipe(
        groups(),
        Arr.map(({ kind, label }) => groupOf({ html, kind, label })),
      ),
    );
