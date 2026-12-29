import { Effect, FileSystem, Option } from "effect";
import type { PlatformError } from "effect";
import type { Plugin } from "vite-plus";

import { nodeServices } from "#/node-services.ts";

/** @hime5 plover.published-maps.installed */
const INSTALLED = "**/node_modules/@r_masseater/plover/dist/**/*.mjs";

/** @hime5 plover.published-maps.mapped */
interface Mapped {
  readonly code: string;
  readonly map: string;
}

const mapped = (
  file: string,
): Effect.Effect<Option.Option<Mapped>, PlatformError.PlatformError, FileSystem.FileSystem> =>
  Effect.gen(function* read() {
    const fs = yield* FileSystem.FileSystem;
    const mapFile = `${file}.map`;
    if (!(yield* fs.exists(mapFile))) {
      return Option.none();
    }
    const code = yield* fs.readFileString(file);
    const map = yield* fs.readFileString(mapFile);
    return Option.some({ code, map });
  });

/** @internal */
export const publishedMaps = (): Plugin => ({
  name: "plover:published-maps",
  apply: "build",
  load: {
    filter: { id: INSTALLED },
    handler: (id): Promise<Mapped | null> =>
      Effect.runPromise(
        mapped(id).pipe(Effect.map(Option.getOrNull), Effect.provide(nodeServices)),
      ),
  },
});
