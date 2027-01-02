import { Cluster, Stack } from "@r_masseater/plover/ui";
import type { Html } from "effect/ui/html";
import { LockKeyhole } from "lucide";

import { messages } from "#/config/index.ts";
import { FormatField, ModelField, RunTrigger } from "#/inspect/configure-run/index.ts";
import { InspectMessage, isReady } from "#/inspect/inspect-model.ts";
import type { InspectMsg, InspectState } from "#/inspect/inspect-model.ts";
import { OpenFileControl } from "#/inspect/open-file/index.ts";
import { ExampleList } from "#/inspect/pick-example/index.ts";
import { Note } from "#/inspect/ui/index.ts";

import { OverlaidText } from "./overlaid-text.ts";

/**
 * @hime5 injection-bisect-demo.inspect-form.part
 * @stability experimental
 */
export type Part = Readonly<{ html: Html.H<InspectMsg>; model: InspectState }>;

const sourceBar = ({ html, model }: Part): ReturnType<Html.H<InspectMsg>["div"]["attr"]> =>
  Cluster(html.div, { gap: "sm" }).children(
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

const runBar = ({ html, model }: Part): ReturnType<Html.H<InspectMsg>["div"]["attr"]> =>
  Cluster(html.div, { gap: "sm", align: "end" }).children(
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
export const InspectForm = (part: Part): ReturnType<Html.H<InspectMsg>["section"]["attr"]> =>
  Stack(part.html.section, { gap: "sm" }).children(
    sourceBar(part),
    OverlaidText(part),
    runBar(part),
    Note({ html: part.html, icon: LockKeyhole, text: messages.text("keyNote") }),
  );
