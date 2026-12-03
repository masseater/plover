import { expect, it } from "@effect/vitest";
import { Effect, String as Str } from "effect";

import { MAX_CHARS } from "#/entities/inspection/index.ts";

import { openDocument } from "./open-document.ts";
import type { Picked, Read } from "./open-document.ts";
import { Opened } from "./opened.ts";

const encoder = new TextEncoder();

const decoder = new TextDecoder();

const TEXT = "text";

const OVER = 10;

const ONE_NOTE = 1;

const bufferOf = (text: string): ArrayBuffer => {
  const bytes = encoder.encode(text);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
};

const fileOf = (name: string, text: string): Picked => ({
  name,
  load: (): Promise<ArrayBuffer> => Promise.resolve(bufferOf(text)),
});

const detached = (): ArrayBuffer => {
  const buffer = bufferOf("本文");
  buffer.transfer();
  return buffer;
};

const read: Read = ({ bytes }) =>
  Effect.sync(() => ({ text: decoder.decode(bytes), format: TEXT }));

it.effect("ends as failed instead of reading when the read dies", () =>
  Effect.gen(function* dies() {
    const opened = yield* openDocument({
      picked: { name: "a.txt", load: (): Promise<ArrayBuffer> => Promise.resolve(detached()) },
      read,
    });

    expect(Opened.guards.Failed(opened)).toBe(true);
  }),
);

it.effect("keeps only the first MAX_CHARS characters of a long file and says so", () =>
  Effect.gen(function* long() {
    const opened = yield* openDocument({
      picked: fileOf("long.txt", Str.repeat(MAX_CHARS + OVER)("あ")),
      read,
    });
    const kept = Opened.match(opened, {
      Read: ({ text, unreadable }) => [text.length, unreadable.length],
      Failed: () => [],
    });

    expect(kept).toStrictEqual([MAX_CHARS, ONE_NOTE]);
  }),
);
