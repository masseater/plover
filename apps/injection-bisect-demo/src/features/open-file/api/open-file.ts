import { Command } from "@effect/ui";
import { DEFAULT_READERS, readDocument } from "@r_masseater/injection-bisect";
import { Schema } from "effect";

import { openDocument } from "#/features/open-file/model/open-document.ts";
import { Opened } from "#/features/open-file/model/opened.ts";

/** @stability experimental */
export class OpenFile extends Command.Service<OpenFile>()("open-file/OpenFile", {
  args: { file: Schema.instanceOf(File) },
  success: Opened,
  mode: "switch",
}) {
  public static readonly live = this.toLayer(({ file }) =>
    openDocument({
      picked: { name: file.name, load: (): Promise<ArrayBuffer> => file.arrayBuffer() },
      read: (input) => readDocument({ ...input, readers: DEFAULT_READERS }),
    }),
  );
}
