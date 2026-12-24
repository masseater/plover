import { Listbox, Menu, Switch, listboxEvents, valuesIn } from "@r_masseater/dorvelin";
import { agentMarks } from "@r_masseater/dorvelin/agent";
import { Array as Arr, Effect, Schema, pipe } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { BrowserHost, Html } from "effect/ui/html";
import { MenuEvents } from "effect/ui/kit";

import { opening, scene, shownIn, unheard } from "#/scene.ts";
import type { Scene } from "#/scene.ts";

/** @hime5 dorvelin-gallery.marked-items.items */
const ITEMS = [
  { value: "copy", label: "Copy", marks: {} },
  { value: "remove", label: "Remove", marks: { confirm: "This deletes the file" } },
  { value: "audit", label: "Audit", marks: { hidden: true } },
] as const;

const markedMenu = (drawsClosed: boolean): Scene =>
  scene({
    init: { open: false, done: "" },
    view: (html, { open, done }, set) =>
      Menu(html, {
        props: { open, items: ITEMS },
        onEmit: (event) =>
          MenuEvents.matchOrElse(
            event,
            { ...opening(set), Picked: ({ value }) => set({ done: value, open: false }) },
            unheard,
          ),
        view: (parts) => {
          const drawn = pipe(
            ITEMS,
            Arr.filter(() => open || drawsClosed),
            Arr.map(({ value, label, marks }) =>
              parts.item({ element: html.div.attrs(agentMarks(marks)).children(label), value }),
            ),
          );
          const popup = parts.popup(html.div.children(...drawn));
          const list = parts.positioner(html.div.children(popup));
          const trigger = parts.trigger({ element: html.button.children("File") });
          return html.div.children(trigger, list, html.output.children(done));
        },
      }),
  });

/** @hime5 dorvelin-gallery.marked-items.list */
const markedList = scene({
  init: { value: valuesIn("audit") },
  view: (html, { value }, set) =>
    Listbox(html, {
      props: { items: ITEMS, value, multiple: true, label: "Steps" },
      onEmit: (event) =>
        listboxEvents().match(event, {
          Picked: (picked) => set({ value: valuesIn(picked.value) }),
        }),
      view: ({ root, option }) => {
        const options = pipe(
          ITEMS,
          Arr.map((item) =>
            option(html.div.attrs(agentMarks(item.marks)).children(item.label), item.value),
          ),
        );
        return root(html.div.children(...options));
      },
    }),
});

/** @hime5 dorvelin-gallery.marked-items.message */
const Message = UiSchema.TaggedEnum({
  Asked: { on: Schema.Boolean },
  Saved: { on: Schema.Boolean },
});

class Save extends Command.Service<Save>()("dorvelin/stage/save", {
  args: { on: Schema.Boolean },
  success: Message,
}) {}

/** @hime5 dorvelin-gallery.marked-items.saving */
const saving = Save.toLayer(
  Effect.succeed(({ on }) => Effect.succeed(Message.Saved({ on })).pipe(Effect.delay("1 second"))),
);

/** @hime5 dorvelin-gallery.marked-items.stage */
const SlowStage = Html.component({
  name: "SlowStage",
  model: Schema.Struct({ on: Schema.Boolean }),
  message: Message,
}).make({
  init: () => ({ on: false }),
  update: {
    Asked: (step, { on }) => step.run(Save.make({ on })),
    Saved: (step, { on }) => step.evolve({ on }),
  },
  view: (html, { on }) =>
    Switch(html, {
      props: { checked: on },
      onToggle: ({ checked }) => Message.Asked({ on: checked }),
      view: ({ root }) => root(html.button.attr("aria-label", "Backup")),
    }),
});

const slowSwitch: Scene = (container) =>
  shownIn(BrowserHost.mount(Component.provide(SlowStage, saving), {}, container));

/** @hime5 dorvelin-gallery.marked-items.scenes */
export const MARKED_ITEMS = {
  markedMenu: markedMenu(true),
  markedMenuWhileOpen: markedMenu(false),
  markedList,
  slowSwitch,
} as const;
