import type { readDocument } from "@r_masseater/injection-bisect";
import { Array as Arr, Effect, Record as Rec, Schema, pipe } from "effect";

import type { Read } from "./open-document.ts";
import { ReadReplySchema } from "./read-message.ts";
import type { ReadReply } from "./read-message.ts";

type Document = Effect.Success<ReturnType<typeof readDocument>>;
type ReadInput = Parameters<typeof readDocument>[0];

/** @hime5 injection-bisect-demo.read-in-worker.workers */
const workers = import.meta.glob<string>("./read-worker.ts", {
  query: "?worker&url",
  import: "default",
  eager: true,
});

/** @hime5 injection-bisect-demo.read-in-worker.worker-url */
const workerUrl = pipe(Rec.values(workers), Arr.join(""));

const replyOf = Schema.decodeUnknownEffect(ReadReplySchema);

const documentOf = (reply: ReadReply): Effect.Effect<Document, string> => {
  if (reply.read) {
    return Effect.succeed(reply.document);
  }
  return Effect.fail(reply.reason);
};

const answered = ({ bytes, name = "" }: ReadInput): Effect.Effect<unknown, string> =>
  Effect.acquireUseRelease(
    Effect.try({ try: () => new Worker(workerUrl, { type: "module" }), catch: String }),
    (worker) =>
      Effect.callback<unknown, string>((resume) => {
        const { port1, port2 } = new MessageChannel();
        port1.addEventListener("message", ({ data }: MessageEvent<unknown>) => {
          resume(Effect.succeed(data));
        });
        port1.start();
        worker.addEventListener("error", ({ message }) => {
          resume(Effect.fail(message));
        });
        worker.postMessage({ name, bytes }, [bytes.buffer, port2]);
      }),
    (worker) =>
      Effect.sync(() => {
        worker.terminate();
      }),
  );

/** @stability experimental */
export const readInWorker: Read = (input) =>
  answered(input).pipe(
    Effect.flatMap((data) => replyOf(data).pipe(Effect.mapError(String))),
    Effect.flatMap(documentOf),
    Effect.mapError((reason) => ({ reason })),
  );
