import { Access, Command } from "@masseater.dev/plover";
import { DEFAULT_READERS, readDocument } from "@r_masseater/injection-bisect";
import { Schema } from "effect";

import { openDocument } from "#/open-file/open-document.ts";
import { Opened } from "#/open-file/opened.ts";

/** @stability experimental */
export class OpenFile extends Command.Service<OpenFile>()({
  impact: "reversible",
  invalidates: () => [],
  access: Access.public,
  args: { file: Schema.instanceOf(File) },
  success: Opened,
  mode: "switch",
}) {}

/**
 * @hime5 injection-bisect-demo.open-file.open-file-live
 * @stability experimental
 */
export const openFileLive = OpenFile.toLayer(({ file }) =>
  openDocument({
    picked: { name: file.name, load: (): Promise<ArrayBuffer> => file.arrayBuffer() },
    read: (input) => readDocument({ ...input, readers: DEFAULT_READERS }),
  }),
);
