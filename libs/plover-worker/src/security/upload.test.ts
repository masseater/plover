import { Effect, Exit, Record as Rec, Result, String as Str, pipe } from "effect";
import { Hex } from "effect/encoding";
import { expect, test } from "vite-plus/test";

import { UploadRefused, VerifiedUploadSchema, verifyUpload } from "./upload.ts";

/** @hime5 plover.upload.test.png */
const PNG = Result.getOrThrow(Hex.decode("89504e470d0a1a0a00"));

/** @hime5 plover.upload.test.html */
const HTML = new TextEncoder().encode("<script>alert(1)</script>");

/** @hime5 plover.upload.test.short-html */
const SHORT_HTML = new TextEncoder().encode("<html>");

/** @hime5 plover.upload.test.images */
const images = verifyUpload({ accept: ["image/png", "image/jpeg"], maxBytes: 16 });

test("an upload passes only when it fits and its first bytes match an accepted type", () => {
  expect({
    png: Effect.runSyncExit(images(PNG)),
    long: Effect.runSyncExit(images(HTML)),
    html: Effect.runSyncExit(images(SHORT_HTML)),
  }).toStrictEqual({
    png: Exit.succeed(VerifiedUploadSchema.make({ type: "image/png", bytes: PNG })),
    long: Exit.fail(UploadRefused.make({ reason: "size", size: HTML.byteLength })),
    html: Exit.fail(UploadRefused.make({ reason: "type", size: SHORT_HTML.byteLength })),
  });
});

/** @hime5 plover.upload.test.avif */
const AVIF = Result.getOrThrow(Hex.decode("000000206674797061766966"));

/** @hime5 plover.upload.test.brands */
const BRANDS = {
  sequence: "0000001c 66747970 61766973 00000000 61766973 6d736631 69736f38",
  collection: "0000001c 66747970 6d696631 00000000 6d696631 61766966 6d696166",
  heic: "00000018 66747970 6d696631 00000000 6d696631 68656963",
  video: "00000018 66747970 69736f6d 00000200 69736f6d 6d703432 61766966",
};

/** @hime5 plover.upload.test.sounds */
const SOUNDS = {
  tagged: "49443303",
  bare: "fffb9064",
  older: "fff34064",
  aac: "fff15080",
  text: "fffe4100",
};

const typeFrom = (hex: string): string => {
  const bytes = pipe(hex, Str.replaceAll(" ", ""), Hex.decode, Result.getOrThrow);
  const verify = verifyUpload({ accept: ["image/avif", "video/mp4", "audio/mpeg"], maxBytes: 64 });
  return verify(bytes).pipe(
    Effect.match({ onSuccess: ({ type }) => type, onFailure: () => "refused" }),
    Effect.runSync,
  );
};

test("every brand an AVIF image may start with and an MP3 file without a tag are recognised", () => {
  expect({
    ...pipe(BRANDS, Rec.map(typeFrom)),
    ...pipe(SOUNDS, Rec.map(typeFrom)),
  }).toStrictEqual({
    sequence: "image/avif",
    collection: "image/avif",
    heic: "refused",
    video: "video/mp4",
    tagged: "audio/mpeg",
    bare: "audio/mpeg",
    older: "audio/mpeg",
    aac: "refused",
    text: "refused",
  });
});

test("an image whose first bytes begin like a video's is never taken for a video", () => {
  const either = verifyUpload({ accept: ["video/mp4", "image/avif"], maxBytes: 16 });
  const videos = verifyUpload({ accept: ["video/mp4"], maxBytes: 16 });

  expect({
    either: Effect.runSyncExit(either(AVIF)),
    videos: Effect.runSyncExit(videos(AVIF)),
  }).toStrictEqual({
    either: Exit.succeed(VerifiedUploadSchema.make({ type: "image/avif", bytes: AVIF })),
    videos: Exit.fail(UploadRefused.make({ reason: "type", size: AVIF.byteLength })),
  });
});
