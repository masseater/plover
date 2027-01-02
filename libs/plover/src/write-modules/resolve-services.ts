import { Array as Arr, Effect, Option, Order, pipe } from "effect";

import type { BuildError } from "#/build-error/index.ts";

import type { ResolvedService } from "./codegen.ts";
import type { ServerFile } from "./server-files.ts";
import { uniqueKeys } from "./unique-keys.ts";

/**
 * @hime5 plover.sources.resolver
 * @internal
 */
export interface Resolver {
  readonly resolve: (source: string, importer: string) => Promise<Readonly<{ id: string }> | null>;
  readonly addWatchFile: (id: string) => void;
}

const byKey = Order.mapInput(Order.String, ({ id, name }: ResolvedService) => `${id}#${name}`);

const sameService = (left: ResolvedService, right: ResolvedService): boolean =>
  left.id === right.id && left.name === right.name;

const resolveService =
  (resolver: Resolver, { file }: ServerFile) =>
  ({
    source,
    name,
  }: Readonly<{ source: string; name: string }>): Effect.Effect<readonly ResolvedService[]> =>
    Effect.promise(() => resolver.resolve(source, file)).pipe(
      Effect.map((found) =>
        pipe(
          Option.fromNullishOr(found),
          Option.map(({ id }) => ({ id, name, source })),
          Option.toArray,
        ),
      ),
    );

const servicesOf =
  (resolver: Resolver) =>
  (file: ServerFile): Effect.Effect<readonly ResolvedService[]> =>
    Effect.forEach(file.services, resolveService(resolver, file), { concurrency: 1 }).pipe(
      Effect.map(Arr.flatten),
    );

/** @internal */
export const resolveAll = (
  resolver: Resolver,
  files: readonly ServerFile[],
): Effect.Effect<readonly ResolvedService[], BuildError> =>
  Effect.forEach(files, servicesOf(resolver), { concurrency: 1 }).pipe(
    Effect.map((found) => Arr.sort(Arr.dedupeWith(Arr.flatten(found), sameService), byKey)),
    Effect.tap(uniqueKeys),
  );
