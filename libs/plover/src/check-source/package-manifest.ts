import { createRequire, findPackageJSON } from "node:module";

import { Option, pipe } from "effect";

/**
 * @hime5 plover.package-manifest.found-manifest
 * @internal
 */
export interface FoundManifest {
  readonly file: string;
  readonly manifest: unknown;
}

/** @internal */
export const manifestOf = (file: string, wanted = file): Option.Option<FoundManifest> =>
  pipe(
    Option.liftThrowable(() => findPackageJSON(wanted, file))(),
    Option.flatMap(Option.fromUndefinedOr),
    Option.flatMap(
      Option.liftThrowable((found): FoundManifest => {
        const manifest: unknown = createRequire(found)(found);
        return { file: found, manifest };
      }),
    ),
  );
