import type { Html } from "@effect/ui/html";
import type { HtmlElement } from "@masseater.dev/effect-ui";
import { LockKeyhole } from "lucide";

import { FormatField, ModelField, RunTrigger } from "#/features/configure-run/index.ts";
import { OpenFileControl } from "#/features/open-file/index.ts";
import { ExampleList } from "#/features/pick-example/index.ts";
import { InspectMessage, isReady } from "#/pages/inspect/model/inspect-model.ts";
import type { InspectMsg, InspectState } from "#/pages/inspect/model/inspect-model.ts";
import { COPY } from "#/shared/config/index.ts";
import { Note } from "#/shared/ui/index.ts";

import { OverlaidText } from "./overlaid-text.ts";

const ROW = "flex flex-wrap gap-2";

type Part = Readonly<{ html: Html.H<InspectMsg>; model: InspectState }>;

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
      Note({ html: part.html, icon: LockKeyhole, text: COPY.keyNote }),
    );
