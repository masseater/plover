import type { detect, readDocument } from "@r_masseater/injection-bisect";
import { Effect, String as Str } from "effect";

import { messages } from "#/config/index.ts";
import { count, MAX_CHARS } from "#/inspection/index.ts";

import { Opened } from "./opened.ts";
import type { OpenedState } from "./opened.ts";

type Unreadable = NonNullable<Parameters<typeof detect>[1]["unreadable"]>[number];
type Document = Effect.Success<ReturnType<typeof readDocument>>;
type ReadInput = Parameters<typeof readDocument>[0];

/** @hime5 injection-bisect-demo.open-document.first */
const FIRST = 0;

/** @hime5 injection-bisect-demo.open-document.read */
export type Read = (input: ReadInput) => Effect.Effect<Document, Readonly<{ reason: string }>>;

/** @hime5 injection-bisect-demo.open-document.picked */
export interface Picked {
  readonly name: string;
  readonly load: () => Promise<ArrayBuffer>;
}

/** @hime5 injection-bisect-demo.open-document.kept */
interface Kept {
  readonly text: string;
  readonly unreadable: readonly Unreadable[];
}

const documentOf = ({
  picked: { name, load },
  read,
}: Readonly<{ picked: Picked; read: Read }>): Effect.Effect<Document, string> =>
  Effect.tryPromise({ try: load, catch: String }).pipe(
    Effect.flatMap((buffer) =>
      read({ bytes: new Uint8Array(buffer), name }).pipe(Effect.mapError(({ reason }) => reason)),
    ),
  );

const keptOf = (name: string, { text, unreadable = [] }: Document): Kept => {
  if (text.length <= MAX_CHARS) {
    return { text, unreadable };
  }
  return {
    text: Str.slice(FIRST, MAX_CHARS)(text),
    unreadable: [
      ...unreadable,
      { name, reason: messages.text("beyond", { chars: count(MAX_CHARS) }) },
    ],
  };
};

/** @stability experimental */
export const openDocument = ({
  picked,
  read,
}: Readonly<{ picked: Picked; read: Read }>): Effect.Effect<OpenedState> => {
  const { name } = picked;
  return documentOf({ picked, read }).pipe(
    Effect.match({
      onFailure: (reason) => Opened.Failed({ name, reason }),
      onSuccess: (document) =>
        Opened.Read({ name, format: document.format, ...keptOf(name, document) }),
    }),
    Effect.catchDefect((defect) => Effect.succeed(Opened.Failed({ name, reason: String(defect) }))),
  );
};
