import { verbatim } from "@r_masseater/plover-model/i18n";
import { Array as Arr, Option, pipe } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { Button, Checkbox, Switch, Tabs } from "#/draw-parts/index.ts";
import { Field, Input, NativeSelect, TextArea, SelectOption } from "#/forms/index.ts";
import { Badge, Cluster, Code, Grid, Stack, Surface, Text } from "#/layout/index.ts";
import {
  ColumnHeadings,
  Table,
  TableBody,
  TableCell,
  TableRow,
  TableRowHead,
} from "#/table/index.ts";
import { ButtonLink, EmptyState, Heading, Link } from "#/text/index.ts";

import { set } from "./part-state.ts";
import type { Drawing, Message } from "./part-state.ts";

/** @hime5 plover.specimen.tones */
const TONES = ["primary", "secondary", "muted", "accent", "destructive", "warning", "success"];

/** @hime5 plover.specimen.surfaces */
const SURFACES = ["card", "popover", "primary", "secondary", "muted", "accent"];

/** @hime5 plover.specimen.formats */
const FORMATS = ["markdown", "html", "plain"];

/** @hime5 plover.specimen.basic-views */
const VIEWS = [
  { value: "week", label: "Week", said: "Plans of the week" },
  { value: "month", label: "Month", said: "Plans of the month" },
] as const;

/** @hime5 plover.specimen.orders */
const ORDERS = [
  { item: "Plain notebook", count: 12 },
  { item: "Ruled notebook", count: 3 },
] as const;

const type: Drawing = (html) => {
  const heading = Heading(html, { level: 3 }).children(verbatim("Heading of a section"));
  const body = Text(html.p).children(verbatim("Body text reads at the size the theme gives it."));
  const quiet = Text(html.p, { quiet: true }).children(verbatim("Quiet text says less."));
  const code = Code(html.code).children(verbatim("theme.ts"));
  const mono = Text(html.p, { mono: true }).children(verbatim("Mono text: "), code);
  return Stack(html.div, { gap: "sm" }).children(heading, body, quiet, mono);
};

const buttons: Drawing = (html) => {
  const pressed = set({});
  const variants = [
    Button(html, { variant: "solid", onPress: pressed }).key("solid").children(verbatim("solid")),
    Button(html, { variant: "outline", onPress: pressed })
      .key("outline")
      .children(verbatim("outline")),
    Button(html, { variant: "ghost", onPress: pressed }).key("ghost").children(verbatim("ghost")),
  ];
  const small = Button(html, { size: "sm", onPress: pressed }).children(verbatim("Small"));
  const large = Button(html, { size: "lg", onPress: pressed }).children(verbatim("Large"));
  const deleting = verbatim("Delete");
  const destructive = Button(html, { tone: "destructive", onPress: pressed }).children(deleting);
  return Stack(html.div, { gap: "sm" }).children(
    Cluster(html.div, { gap: "sm" }).children(variants),
    Cluster(html.div, { gap: "sm" }).children(small, large, destructive),
  );
};

const links: Drawing = (html) => {
  const plain = Link(html, { href: "#Links" }).children(verbatim("A link in text"));
  const quiet = Link(html, { href: "#Links", quiet: true }).children(verbatim("A quiet link"));
  const button = ButtonLink(html, { href: "#Links", variant: "outline" });
  return Cluster(html.div, { gap: "md" }).children(
    plain,
    quiet,
    button.children(verbatim("A link as a button")),
  );
};

const badges: Drawing = (html) => {
  const row = (outline: boolean): View.Content<Message> => {
    const badge = (tone: string): View.Content<Message> => {
      const label = verbatim(tone);
      return Badge(html.span, { tone, outline }).key(tone).children(label);
    };
    const each = pipe(TONES, Arr.map(badge));
    return Cluster(html.div, { gap: "sm" }).children(each);
  };
  return Stack(html.div, { gap: "sm" }).children(row(false), row(true));
};

const surfaces: Drawing = (html) => {
  const surface = (tone: string): View.Content<Message> => {
    const name = Text(html.p, { bold: true }).children(verbatim(tone));
    const line = Text(html.p).children(verbatim("Text on this surface."));
    return Surface(html.div, { tone, padding: "md", gap: "sm" }).key(tone).children(name, line);
  };
  const each = pipe(SURFACES, Arr.map(surface));
  return Grid(html.div, { gap: "md", min: "sm" }).children(each);
};

const formatOption =
  (html: Html.H<Message>) =>
  (format: string): View.Content<Message> => {
    const label = verbatim(format);
    return SelectOption(html, { value: format }).key(format).children(label);
  };

const fields: Drawing = (html, state) => {
  const title = Field(html, {
    key: "title",
    label: verbatim("Title"),
    description: Option.some(verbatim("Shown at the top of the list.")),
    error: Option.none(),
    control: (control) =>
      Input(html, {
        label: control,
        autocomplete: "off",
        value: state.title,
        onUpdate: (written) => set({ title: written }),
      }),
  });
  const email = Field(html, {
    key: "email",
    label: verbatim("Email"),
    description: Option.none(),
    error: Option.some(verbatim("Write an address with @.")),
    control: (control) =>
      Input(html, { label: control, autocomplete: "email", kind: "email", value: "ada" }),
  });
  const story = TextArea(html, {
    label: verbatim("Story"),
    value: state.story,
    onUpdate: (written) => set({ story: written }),
  });
  const options = pipe(FORMATS, Arr.map(formatOption(html)));
  const format = NativeSelect(html, { label: verbatim("Format") })
    .value(state.format)
    .on("change", ({ value }) => set({ format: value }))
    .children(options);
  return Stack(html.div, { gap: "md" }).children(title, email, story, format);
};

const toggles: Drawing = (html, state) => {
  const agree = verbatim("Agree to the terms");
  const alerts = verbatim("Alerts");
  return Cluster(html.div, { gap: "lg" }).children(
    Checkbox(html, {
      props: { checked: state.agreed },
      onEmit: { Toggled: ({ checked }) => set({ agreed: checked }) },
      view: ({ root }) => html.label.children(root(html.button), agree),
    }),
    Switch(html, {
      props: { checked: state.alerts },
      onToggle: ({ checked }) => set({ alerts: checked }),
      view: ({ root, thumb }) => {
        const knob = thumb(html.span);
        return html.label.children(root(html.button.children(knob)), alerts);
      },
    }),
  );
};

const tabs: Drawing = (html, state) =>
  Tabs(html, {
    props: { value: state.tab, tabs: VIEWS },
    onEmit: { Selected: ({ value }) => set({ tab: value }) },
    view: ({ root, list, tab, panel }) => {
      const head = (view: (typeof VIEWS)[number]): View.Content<Message> => {
        const label = verbatim(view.label);
        return tab({ element: html.button.children(label), value: view.value });
      };
      const shown = (view: (typeof VIEWS)[number]): View.Content<Message> | undefined => {
        const said = verbatim(view.said);
        return panel({ element: html.div.children(said), value: view.value });
      };
      const heads = pipe(VIEWS, Arr.map(head));
      const panels = pipe(VIEWS, Arr.map(shown));
      const span = verbatim("Span");
      const row = list(html.div.attr("aria-label", span).children(heads));
      return root(html.div.children(row, panels));
    },
  });

const orderRow =
  (html: Html.H<Message>) =>
  ({ item, count }: (typeof ORDERS)[number]): View.Content<Message> => {
    const head = TableRowHead(html).children(verbatim(item));
    const amount = verbatim(`${count}`);
    return TableRow(html)
      .key(item)
      .children(head, TableCell(html, { numeric: true }).children(amount));
  };

const table: Drawing = (html) => {
  const headings = ColumnHeadings(html, [
    { key: "item", label: verbatim("Item") },
    { key: "count", label: verbatim("Count"), numeric: true },
  ]);
  const each = pipe(ORDERS, Arr.map(orderRow(html)));
  const rows = TableBody(html).children(each);
  return Table(html, { label: verbatim("Orders"), children: [headings, rows] });
};

const empty: Drawing = (html) => EmptyState(html, { title: verbatim("Nothing is planned yet.") });

/**
 * @hime5 plover.specimen.basics
 * @internal
 */
export const BASICS = {
  Type: type,
  Buttons: buttons,
  Links: links,
  Badges: badges,
  Surfaces: surfaces,
  Fields: fields,
  Toggles: toggles,
  Tabs: tabs,
  Table: table,
  Empty: empty,
};
