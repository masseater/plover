import { DEFAULT_READERS, readDocument } from "@r_masseater/injection-bisect";
import { Effect, Option, Schema } from "effect";

import { ReadAskSchema } from "./read-message.ts";
import type { ReadAsk, ReadReply } from "./read-message.ts";

const askOf = Schema.decodeUnknownOption(ReadAskSchema);

const replied = (ask: ReadAsk): Effect.Effect<ReadReply> =>
  readDocument({ bytes: ask.bytes, name: ask.name, readers: DEFAULT_READERS }).pipe(
    Effect.match({
      onFailure: ({ reason }): ReadReply => ({ read: false, reason }),
      onSuccess: ({ text, format, unreadable = [] }): ReadReply => ({
        read: true,
        document: { text, format, unreadable },
      }),
    }),
    Effect.catchDefect((defect) =>
      Effect.succeed<ReadReply>({ read: false, reason: String(defect) }),
    ),
  );

const sentTo =
  (ports: readonly MessagePort[]) =>
  (reply: ReadReply): void => {
    for (const port of ports) {
      port.postMessage(reply, { transfer: [] });
    }
  };

globalThis.addEventListener("message", ({ data, ports }: MessageEvent<unknown>) => {
  const send = sentTo(ports);
  Option.map(askOf(data), (ask) => Effect.runFork(replied(ask).pipe(Effect.map(send))));
});
