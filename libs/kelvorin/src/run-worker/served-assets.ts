import { Assets } from "@alchemy.run/cloudflare-runtime/core/bindings";
import type { Assets as AssetSettings } from "@alchemy.run/cloudflare-runtime/core/RuntimeWorker";
import { Array as Arr, Effect, FileSystem, Path } from "effect";

/** @hime5 kelvorin.served-assets.served-assets */
export type ServedAssets = Readonly<
  Pick<AssetSettings, "basePath" | "notFoundHandling"> & {
    binding?: string;
    directory: string;
    runWorkerFirst?: readonly string[];
  }
>;

/** @hime5 kelvorin.served-assets.binding */
const BINDING = "ASSETS";

const rulesIn = Effect.fn(function* rulesIn(key: "headers" | "redirects", file: string) {
  const fs = yield* FileSystem.FileSystem;
  return yield* fs.readFileString(file).pipe(
    Effect.map((text) => ({ [key]: text })),
    Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed({})),
  );
});

/** @internal */
export const assetsOf = Effect.fn(function* assetsOf({
  binding = BINDING,
  directory,
  runWorkerFirst = [],
  ...settings
}: ServedAssets) {
  const path = yield* Path.Path;
  const headers = yield* rulesIn("headers", path.join(directory, "_headers"));
  const redirects = yield* rulesIn("redirects", path.join(directory, "_redirects"));
  return {
    bindings: [Assets.local(binding)],
    settings: {
      assets: {
        ...settings,
        directory,
        runWorkerFirst: Arr.match(runWorkerFirst, {
          onEmpty: () => false,
          onNonEmpty: (paths) => [...paths],
        }),
        ...headers,
        ...redirects,
      },
    },
  };
});
