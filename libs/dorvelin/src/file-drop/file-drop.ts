import { Array as Arr, Option, Result, Schema, String as Str, pipe } from "effect";
import { Mount, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  FileDrop as KitFileDrop,
  FileDropEvents as KitFileDropEvents,
  FileDropProps as KitFileDropProps,
  FileDropRejectReason,
} from "effect/ui/kit";

import { describePart, takes } from "#/describe-part/index.ts";
import { stateless } from "#/flag.ts";

import { checkedFiles } from "./accepted.ts";
import { Files, PickFolder, SyncFiles } from "./mounts.ts";

/**
 * @hime5 dorvelin.file-drop.props
 * @stability experimental
 */
export const FileDropProps = Schema.Struct({
  ...KitFileDropProps.fields,
  files: Schema.optional(Files),
  name: Schema.optional(Schema.String),
  form: Schema.optional(Schema.String),
});

type Props = typeof FileDropProps.Type;

/**
 * @hime5 dorvelin.file-drop.events
 * @stability experimental
 */
export const FileDropEvents = UiSchema.TaggedEnum({
  Picked: { files: Files },
  Rejected: { files: Files, reason: FileDropRejectReason },
  Removed: { index: Schema.Finite },
});

/** @stability experimental */
export const fileDropEvents = (): typeof FileDropEvents => FileDropEvents;

/** @hime5 dorvelin.file-drop.message */
const FileDropMessage = UiSchema.TaggedEnum({
  Asked: { event: KitFileDropEvents },
  PickedFolder: { files: Files },
  Removed: { index: Schema.Finite },
});

/** @hime5 dorvelin.file-drop.headless */
const Headless = Html.component({
  name: "DorvelinFileDrop",
  props: FileDropProps,
  model: Schema.Null,
  message: FileDropMessage,
  events: FileDropEvents,
  restore: false,
}).make({
  init: stateless,
  update: {
    Asked: (step, { event }) => step.emit(event),
    PickedFolder: (step, { files }) => {
      const { taken, turned } = checkedFiles(files, { ...step.props, multiple: true });
      const refused = pipe(
        turned,
        Arr.map((given) => FileDropEvents.Rejected(given)),
      );
      if (Arr.isReadonlyArrayEmpty(taken)) {
        return step.emit(...refused);
      }
      return step.emit(FileDropEvents.Picked({ files: taken }), ...refused);
    },
    Removed: (step, { index }) => step.emit(FileDropEvents.Removed({ index })),
  },
  parts: (part) => {
    const { files = [], name, form, ...props } = part.props;
    const disabled = props.disabled === true;
    return part.child(KitFileDrop, {
      props,
      onEmit: (event) => FileDropMessage.Asked({ event }),
      parts: (drop) => ({
        ...drop,
        files,
        folderTrigger: part.part("button", (element) =>
          element
            .attr("type", "button")
            .disabled(disabled)
            .onMount(
              pipe(
                PickFolder({}),
                Mount.map((picked) => FileDropMessage.PickedFolder({ files: picked })),
              ),
            ),
        ),
        remove: part.part("button", (element, index: number) =>
          element
            .attr("type", "button")
            .disabled(disabled)
            .on("click", FileDropMessage.Removed({ index })),
        ),
        field: part.part("input", (element) =>
          element
            .attrs({ type: "file", name, form, hidden: "", multiple: "", tabindex: "-1" })
            .onMount(SyncFiles({ files })),
        ),
      }),
    });
  },
});

/** @hime5 dorvelin.file-drop.text-file */
const TextFile = Schema.Struct({
  name: Schema.String,
  type: Schema.optional(Schema.String),
  text: Schema.String,
});

const added = (
  props: Props,
  given: readonly (typeof TextFile.Type)[],
): Result.Result<typeof FileDropEvents.Type, string> => {
  const files = pipe(
    given,
    Arr.map(({ name, text, type = "text/plain" }) => new File([text], name, { type })),
  );
  const { taken, turned } = checkedFiles(files, props);
  return pipe(
    Arr.head(turned),
    Option.match({
      onNone: () => Result.succeed(FileDropEvents.Picked({ files: taken })),
      onSome: ({ reason }) => Result.fail(pipe(reason, Str.replaceAll("-", " "))),
    }),
  );
};

/** @stability experimental */
export const FileDrop = describePart(Headless, {
  kind: "file-drop",
  anchors: ["root", "trigger"],
  face: ({ files = [], disabled }) => ({
    value: pipe(
      files,
      Arr.map(({ name }) => name),
    ),
    disabled,
  }),
  actions: {
    add: takes("Add files made of text.", Schema.Array(TextFile), added),
    remove: takes("Take one file out by its name.", Schema.String, ({ files = [] }, name) =>
      pipe(
        Arr.findFirstIndex(files, (file) => file.name === name),
        Option.map((index) => FileDropEvents.Removed({ index })),
        Result.fromOption(() => `there is no file named ${name}`),
      ),
    ),
  },
});
