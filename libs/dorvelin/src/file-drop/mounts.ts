import { Effect, Array as Arr, Schema } from "effect";

import { behavior } from "#/behavior.ts";

/**
 * @hime5 dorvelin.file-drop.file-schema
 * @internal
 */
export const Files = Schema.Array(Schema.instanceOf(File));

/**
 * @internal
 */
export const PickFolder = behavior<readonly File[]>()(
  "DorvelinPickFolder",
  {},
  ({ node, signal, tell }) =>
    Effect.sync(() => {
      node.addEventListener(
        "click",
        () => {
          const input = node.ownerDocument.createElement("input");
          input.type = "file";
          input.webkitdirectory = true;
          input.addEventListener(
            "change",
            () => {
              tell(Arr.fromIterable(input.files ?? []));
            },
            { signal },
          );
          input.click();
        },
        { signal },
      );
    }),
);

/**
 * @internal
 */
export const SyncFiles = behavior<never>()("DorvelinSyncFiles", { files: Files }, (attached) =>
  Effect.sync(() => {
    const { node, whenChanged, latest } = attached;
    const sync = ({ files }: { readonly files: readonly File[] }): void => {
      if (node instanceof HTMLInputElement) {
        const transfer = new DataTransfer();
        for (const file of files) {
          transfer.items.add(file);
        }
        node.files = transfer.files;
      }
    };
    whenChanged(sync);
    sync(latest());
  }),
);
