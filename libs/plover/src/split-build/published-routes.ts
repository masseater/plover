import { Array as Arr, Config, Effect, FileSystem, Order, Path, Schema, pipe } from "effect";
import type { PlatformError } from "effect";

import type { Listing } from "#/model/index.ts";

import { BuildError } from "./build-error.ts";

/**
 * @hime5 plover.published-routes.ledger-file
 * @internal
 */
export const LEDGER_FILE = "routes.published.json";

/** @hime5 plover.published-routes.ledger */
const Ledger = Schema.Array(Schema.String).pipe(Schema.fromJsonString);

/** @internal */
export type LedgerOf = (typeof Listing.Type)["ledger"];

/** @internal */
export const unaccountedRoutes = (
  published: readonly string[],
  { routes, retired }: LedgerOf,
): readonly string[] =>
  pipe(
    published,
    Arr.filter((path) => !Arr.contains(routes, path) && !Arr.contains(retired, path)),
  );

/** @internal */
export const nextLedger = (published: readonly string[], { routes }: LedgerOf): readonly string[] =>
  Arr.sort(Arr.dedupe([...published, ...routes]), Order.String);

const readLedger = (
  file: string,
): Effect.Effect<
  readonly string[],
  PlatformError.PlatformError | Schema.SchemaError,
  FileSystem.FileSystem
> =>
  Effect.gen(function* read() {
    const fs = yield* FileSystem.FileSystem;
    if (!(yield* fs.exists(file))) {
      return [];
    }
    return yield* fs.readFileString(file).pipe(Effect.flatMap(Schema.decodeEffect(Ledger)));
  });

const removedMessage = (removed: readonly string[]): string =>
  `plover found published routes that the app no longer serves: ${Arr.join(removed, ", ")}. Add each to visibility.redirects with the path it moved to, or to visibility.gone when it is gone for good.`;

/** @hime5 plover.published-routes.in-ci */
const IN_CI = Config.Boolean("CI").pipe(Config.withDefault(false));

const written =
  (file: string, published: readonly string[]) =>
  (
    next: readonly string[],
  ): Effect.Effect<
    void,
    BuildError | PlatformError.PlatformError | Config.ConfigError | Schema.SchemaError,
    FileSystem.FileSystem
  > =>
    Effect.gen(function* write() {
      if (Arr.join(published, "\n") === Arr.join(next, "\n")) {
        return yield* Effect.void;
      }
      if (yield* IN_CI) {
        return yield* BuildError.make({
          message: `plover found routes missing from ${LEDGER_FILE}. Build the app locally and commit the file it writes.`,
        });
      }
      const fs = yield* FileSystem.FileSystem;
      const text = yield* Schema.encodeEffect(Ledger)(next);
      return yield* fs.writeFileString(file, `${text}\n`);
    });

/** @internal */
export const publishedRoutesChecked = (
  root: string,
  ledger: LedgerOf,
): Effect.Effect<
  void,
  BuildError | PlatformError.PlatformError | Config.ConfigError | Schema.SchemaError,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* checked() {
    if (!Arr.isReadonlyArrayNonEmpty(ledger.routes)) {
      return yield* Effect.void;
    }
    const path = yield* Path.Path;
    const file = path.join(root, LEDGER_FILE);
    const published = yield* readLedger(file);
    const removed = unaccountedRoutes(published, ledger);
    if (Arr.isReadonlyArrayNonEmpty(removed)) {
      return yield* BuildError.make({ message: removedMessage(removed) });
    }
    return yield* written(file, published)(nextLedger(published, ledger));
  });
