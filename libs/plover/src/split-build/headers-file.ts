import { trimSlashes } from "@r_masseater/quinvaro";
import { assetHeaders } from "@r_masseater/workers-otel/security-headers";
import { Effect, FileSystem, Path } from "effect";
import type { PlatformError } from "effect";

/**
 * @hime5 plover.headers-file.headers-file
 * @internal
 */
export const HEADERS_FILE = "_headers";

/** @internal */
export const headersWritten = (
  client: string,
  base: string,
  page: Readonly<Record<string, string>>,
): Effect.Effect<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* headers() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const file = path.join(client, HEADERS_FILE);
    if (yield* fs.exists(file)) {
      return;
    }
    const rules = assetHeaders({ page, base: trimSlashes({ trailing: true })(base) });
    yield* fs.writeFileString(file, rules);
  });
