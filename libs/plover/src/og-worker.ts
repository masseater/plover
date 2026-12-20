import { parentPort, workerData } from "node:worker_threads";
import type { MessagePort } from "node:worker_threads";

import { Resvg } from "@resvg/resvg-js";
import { Effect, Schema } from "effect";

/** @hime5 plover.og-worker.setup */
const Setup = Schema.Struct({ fontFiles: Schema.Array(Schema.String), family: Schema.String });

/** @hime5 plover.og-worker.no-transfer */
const NO_TRANSFER: [] = [];

const decodeSvg = Schema.decodeUnknownEffect(Schema.String);

const answered =
  (port: MessagePort, setup: typeof Setup.Type) =>
  (svg: unknown): void => {
    const options = {
      font: {
        fontFiles: [...setup.fontFiles],
        loadSystemFonts: false,
        defaultFontFamily: setup.family,
      },
    };
    const drawn = decodeSvg(svg).pipe(
      Effect.map((text) => new Resvg(text, options).render().asPng()),
      Effect.flatMap((png) =>
        Effect.sync(() => {
          port.postMessage(png, NO_TRANSFER);
        }),
      ),
    );
    Effect.runFork(drawn);
  };

const served = (port: MessagePort): Effect.Effect<void, Schema.SchemaError> =>
  Schema.decodeUnknownEffect(Setup)(workerData).pipe(
    Effect.flatMap((setup) =>
      Effect.sync(() => {
        port.on("message", answered(port, setup));
      }),
    ),
  );

Effect.runFork(Effect.fromNullishOr(parentPort).pipe(Effect.flatMap(served)));
