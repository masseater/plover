import { publicAccess, commandService } from "@r_masseater/plover";
import { Schema } from "effect";

import { openDocument } from "#/open-file/open-document.ts";
import { Opened } from "#/open-file/opened.ts";
import { readInWorker } from "#/open-file/read-in-worker.ts";

/** @stability experimental */
export class OpenFile extends commandService<OpenFile>()({
  impact: "reversible",
  invalidates: () => [],
  optimistic: false,
  notice: { success: "none" },
  access: publicAccess(),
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
    read: readInWorker,
  }),
);
