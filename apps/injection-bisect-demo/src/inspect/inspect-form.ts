import type { HtmlElement } from "@masseater.dev/effect-ui";
import type { Html } from "effect/ui/html";
import { LockKeyhole } from "lucide";

import { messages } from "#/config/index.ts";
import { FormatField, ModelField, RunTrigger } from "#/configure-run/index.ts";
import { InspectMessage, isReady } from "#/inspect/inspect-model.ts";
import type { InspectMsg, InspectState } from "#/inspect/inspect-model.ts";
import { OpenFileControl } from "#/open-file/index.ts";
import { ExampleList } from "#/pick-example/index.ts";
import { Note } from "#/ui/index.ts";

import { OverlaidText } from "./overlaid-text.ts";

/** @hime5 injection-bisect-demo.inspect-form.row */
const ROW = "flex flex-wrap gap-2";

/**
 * @hime5 injection-bisect-demo.inspect-form.part
 * @stability experimental
 */
export type Part = Readonly<{ html: Html.H<InspectMsg>; model: InspectState }>;

const sourceBar = ({ html, model }: Part): HtmlElement<InspectMsg, "div"> =>
  html.div.class(ROW).children(
    ExampleList({
      html,
      text: model.text,
      onPick: (name) => InspectMessage.PickedExample({ name }),
    }),
    FormatField({
      html,
      format: model.format,
      onChange: (format) => InspectMessage.ChangedFormat({ format }),
    }),
    OpenFileControl({
      html,
      opening: model.opening,
      onChoose: (files) => InspectMessage.ChoseFiles({ files }),
    }),
  );

const runBar = ({ html, model }: Part): HtmlElement<InspectMsg, "div"> =>
  html.div.class(ROW).children(
    ModelField({
      html,
      model: model.model,
      onChange: (id) => InspectMessage.ChangedModel({ model: id }),
    }),
    RunTrigger(html, {
      key: "run",
      props: { ready: isReady(model) },
      onEmit: { Submitted: ({ apiKey }) => InspectMessage.ClickedRun({ apiKey }) },
    }),
  );

/** @stability experimental */
export const InspectForm = (part: Part): HtmlElement<InspectMsg, "section"> =>
  part.html.section
    .class("flex min-w-0 flex-col gap-3")
    .children(
      sourceBar(part),
      OverlaidText(part),
      runBar(part),
      Note({ html: part.html, icon: LockKeyhole, text: messages.text("keyNote") }),
    );
