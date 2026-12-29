import {
  Button,
  ConfirmDialog,
  Confirmer,
  ToastProvider,
  confirmerLayer,
  trackedByToast,
} from "@r_masseater/dorvelin";
import { Array as Arr, Effect, Layer, Schema, pipe } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { BrowserHost, Html } from "effect/ui/html";
import { Toaster, ToasterRelay } from "effect/ui/kit";

import { shownIn } from "#/scene.ts";
import type { Scene } from "#/scene.ts";

/** @hime5 dorvelin-gallery.notices.message */
const Message = UiSchema.TaggedEnum({
  PressedRemove: {},
  PressedSave: {},
  PressedUndo: {},
  PressedBreak: {},
  Answered: { said: Schema.String },
});

class DoJob extends Command.Service<DoJob>()("dorvelin/stage/do-job", {
  args: { job: Schema.Literals(["remove", "save", "undo", "break"]) },
  success: Message,
}) {}

const answered = (said: string): typeof Message.Type => Message.Answered({ said });

/** @hime5 dorvelin-gallery.notices.working */
const working = DoJob.toLayer(
  Effect.gen(function* works() {
    const confirmer = yield* Confirmer;
    const toaster = yield* Toaster;
    const remove = pipe(
      confirmer.ask({ title: "Remove the note?", confirm: "Remove", destructive: true }),
      Effect.map((yes) => answered(`remove ${String(yes)}`)),
    );
    const save = pipe(
      Effect.sleep("150 millis"),
      trackedByToast({
        id: "save",
        pending: { title: "Saving" },
        success: () => ({ title: "Saved" }),
        failure: () => ({ title: "Not saved" }),
      }),
      Effect.as(answered("saved")),
      Effect.provideService(Toaster, toaster),
    );
    const undo = pipe(
      Effect.sleep("150 millis"),
      Effect.andThen(toaster.close("save")),
      Effect.as(answered("undone")),
    );
    const broken = pipe(
      Effect.die("broken"),
      trackedByToast({
        id: "break",
        pending: { title: "Breaking" },
        success: () => ({ title: "Not broken" }),
        failure: () => ({ title: "Refused" }),
      }),
      Effect.catchDefect(() => Effect.succeed(answered("broken"))),
      Effect.provideService(Toaster, toaster),
    );
    const jobs = { remove, save, undo, break: broken };
    return ({ job }): Effect.Effect<typeof Message.Type> => jobs[job];
  }),
);

/** @hime5 dorvelin-gallery.notices.stage */
const Stage = Html.component({
  name: "Stage",
  model: Schema.Struct({ said: Schema.String, undoing: Schema.Boolean }),
  message: Message,
}).make({
  init: () => ({ said: "", undoing: false }),
  update: {
    PressedRemove: (step) => step.run(DoJob.make({ job: "remove" })),
    PressedSave: (step) => step.run(DoJob.make({ job: "save" })),
    PressedBreak: (step) => step.run(DoJob.make({ job: "break" })),
    PressedUndo: (step) => step.evolve({ undoing: true }).run(DoJob.make({ job: "undo" })),
    Answered: (step, { said }) => step.evolve({ said, undoing: false }),
  },
  view: (html, model) =>
    ToastProvider(html, {
      view: ({ toasts, viewport, root, title, close, action }) => {
        const drawn = pipe(
          toasts,
          Arr.map((toast) => {
            const undo = Button(html, {
              element: html.button.children("Undo"),
              props: { pending: model.undoing, pendingText: "Undoing" },
              onPress: Message.PressedUndo(),
            });
            const words = title({ element: html.div, toast }).children(toast.title ?? "");
            const closing = close({ element: html.button, toast }).children("Close");
            const acting = action({ element: undo, toast });
            return root({ element: html.div, toast }).children(words, acting, closing);
          }),
        );
        const dialog = ConfirmDialog(html, {
          view: (parts) => {
            const cancel = parts.cancel(html.button.children("Cancel"));
            const { title: asked, confirm: agree = "OK" } = parts.question;
            const heading = parts.title(html.h2.children(asked));
            const confirm = parts.confirm(html.button.children(agree));
            const popup = parts.popup(html.div).children(heading, cancel, confirm);
            const portal = parts.portal(html.div.children(popup));
            return html.div.children(portal);
          },
        });
        const said = html.output.children(model.said);
        const shown = viewport(html.div).children(...drawn);
        return html.div.children(
          ToasterRelay(html, {}),
          shown,
          html.button.on("click", Message.PressedRemove()).children("Remove"),
          html.button.on("click", Message.PressedSave()).children("Save"),
          html.button.on("click", Message.PressedBreak()).children("Break"),
          dialog,
          said,
        );
      },
    }),
});

/** @hime5 dorvelin-gallery.notices.services */
const services = Layer.mergeAll(confirmerLayer, Toaster.layer);

/** @hime5 dorvelin-gallery.notices.root */
const Root = Component.provide(Stage, pipe(working, Layer.provideMerge(services)));

const notices: Scene = (container) => shownIn(BrowserHost.mount(Root, {}, container));

/** @hime5 dorvelin-gallery.notices.scenes */
export const NOTICES = { notices } as const;
