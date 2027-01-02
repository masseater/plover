import { parentPort } from "node:worker_threads";
import type { MessagePort } from "node:worker_threads";

import { Resvg } from "@resvg/resvg-js";
import { Effect, Schema } from "effect";

/** @hime5 plover.og-worker.no-transfer */
const NO_TRANSFER: [] = [];

const decodeSvg = Schema.decodeUnknownEffect(Schema.String);

const answered = (port: MessagePort, svg: unknown): Effect.Effect<void, Schema.SchemaError> =>
  decodeSvg(svg).pipe(
    Effect.map((text) => new Resvg(text, { font: { loadSystemFonts: false } }).render().asPng()),
    Effect.flatMap((png) =>
      Effect.sync(() => {
        port.postMessage(png, NO_TRANSFER);
      }),
    ),
  );

const served = (port: MessagePort): Effect.Effect<void> =>
  Effect.sync(() => {
    port.on("message", (svg: unknown) => {
      Effect.runFork(answered(port, svg));
    });
  });

Effect.runFork(Effect.fromNullishOr(parentPort).pipe(Effect.flatMap(served)));
