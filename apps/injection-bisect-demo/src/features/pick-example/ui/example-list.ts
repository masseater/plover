import type { Html } from "@effect/ui/html";
import { NativeSelect } from "@masseater.dev/effect-ui";
import type { HtmlElement } from "@masseater.dev/effect-ui";
import { Array as Arr, Option, pipe } from "effect";

import { EXAMPLES } from "#/entities/inspection/index.ts";
import type { Example } from "#/entities/inspection/index.ts";
import { COPY } from "#/shared/config/index.ts";

const GROUPS = [
  { kind: "injected", label: COPY.injected },
  { kind: "clean", label: COPY.clean },
] as const satisfies readonly { kind: Example["kind"]; label: string }[];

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
}: Readonly<{ html: Html.H<Msg>; kind: Example["kind"]; label: string }>): HtmlElement<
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
        Arr.map(({ name }) => html.option.key(name).attr("value", name).children(name)),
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
    .attr("aria-label", COPY.examples)
    .value(pickedOf(text))
    .on("change", ({ value }) => onPick(value))
    .children(
      html.option.attr("value", UNPICKED).disabled(true).children(COPY.examples),
      pipe(
        GROUPS,
        Arr.map(({ kind, label }) => groupOf({ html, kind, label })),
      ),
    );
