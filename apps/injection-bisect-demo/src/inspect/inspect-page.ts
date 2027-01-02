import { Array as Arr, Layer, Option } from "effect";
import { Command, Component } from "effect/ui";
import { Html } from "effect/ui/html";

import { ANY_FORMAT } from "#/config/index.ts";
import {
  INITIAL,
  InspectMessage,
  InspectModel,
  isReading,
  isReady,
} from "#/inspect/inspect-model.ts";
import { EXAMPLES, Opening, openedOf, unreadableOf } from "#/inspect/inspection/index.ts";
import { OpenFile, openFileLive, Opened } from "#/inspect/open-file/index.ts";
import { RunInspection, runInspectionLive } from "#/inspect/run-inspection/index.ts";

import { InspectView } from "./inspect-view.ts";

const exampleNamed = (name: string): Option.Option<string> =>
  Option.map(
    Arr.findFirst(EXAMPLES, (example) => example.name === name),
    ({ text }) => text,
  );

/** @stability experimental */
export const InspectPageNoDeps = Html.component({
  name: "InspectPage",
  model: InspectModel,
  message: InspectMessage,
}).make({
  init: () => INITIAL,
  update: {
    EditedText: (step, { text }) =>
      step.evolve({ text: () => text, opening: () => Opening.Idle() }),
    ChangedModel: (step, { model }) => step.evolve({ model: () => model }),
    ChangedFormat: (step, { format }) => step.evolve({ format: () => format }),
    PickedExample: (step, { name }) =>
      Option.match(exampleNamed(name), {
        onNone: () => step.model,
        onSome: (text) =>
          step.evolve({
            text: () => text,
            format: () => ANY_FORMAT,
            opening: () => Opening.Idle(),
          }),
      }),
    ChoseFiles: (step, { files }) =>
      Option.match(Arr.head(files), {
        onNone: () => step.model,
        onSome: (file) =>
          step
            .evolve({ opening: () => Opening.Reading({ name: file.name }) })
            .run(
              OpenFile.make({ file }).pipe(
                Command.map((opened) => InspectMessage.OpenedFile({ opened })),
              ),
            ),
      }),
    OpenedFile: (step, { opened }) => {
      if (!isReading(step.model, opened.name)) {
        return step.model;
      }
      return Opened.match(opened, {
        Read: ({ name, text, format, unreadable }) =>
          step.evolve({
            text: () => text,
            format: () => format,
            opening: () => openedOf({ name, unreadable }),
          }),
        Failed: ({ name, reason }) =>
          step.evolve({ opening: () => Opening.Failed({ name, reason }) }),
      });
    },
    ClickedRun: (step, { apiKey }) => {
      if (!isReady(step.model)) {
        return step.model;
      }
      const { text, model, format, opening } = step.model;
      return step
        .evolve({
          focus: () => Option.none(),
          run: () => Option.some({ text, model, events: [] }),
        })
        .run(
          RunInspection.make({
            text,
            apiKey,
            model,
            format,
            unreadable: unreadableOf(opening),
          }).pipe(Command.map((event) => InspectMessage.GotEvent({ event }))),
        );
    },
    GotEvent: (step, { event }) =>
      step.evolve({ run: Option.map((run) => ({ ...run, events: [...run.events, event] })) }),
    FocusedProbe: (step, { id }) => step.evolve({ focus: () => Option.some(id) }),
    LeftProbe: (step) => step.evolve({ focus: () => Option.none() }),
  },
  view: InspectView,
});

/** @stability experimental */
export const InspectPage = InspectPageNoDeps.pipe(
  Component.provide(Layer.mergeAll(openFileLive, runInspectionLive)),
);
