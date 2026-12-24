import { Effect, Exit, Result } from "effect";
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
