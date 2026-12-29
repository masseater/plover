import { Array as Arr, Effect, Record as Rec, pipe } from "effect";

import { BuildError } from "#/build-error/index.ts";

import type { ResolvedService } from "./codegen.ts";

const sharedMessage = (name: string, services: readonly ResolvedService[]): string => {
  const places = pipe(
    services,
    Arr.map(({ source }) => source),
    Arr.join(" and "),
  );
  return `${name} is declared in ${places}. plover uses a query's or command's class name as its key, so each one needs its own name. Rename one of them, or import the same class through one path.`;
};

const sameFile = (left: ResolvedService, right: ResolvedService): boolean => left.id === right.id;

const isShared = ([, found]: readonly [string, readonly ResolvedService[]]): boolean => {
  const [, ...others] = Arr.dedupeWith(found, sameFile);
  return Arr.isReadonlyArrayNonEmpty(others);
};

const failure = (
  clashes: readonly (readonly [string, readonly ResolvedService[]])[],
): BuildError => {
  const message = pipe(
    clashes,
    Arr.map(([name, found]) => sharedMessage(name, found)),
    Arr.join("\n"),
  );
  return BuildError.make({ message });
};

/** @internal */
export const uniqueKeys = (
  services: readonly ResolvedService[],
): Effect.Effect<void, BuildError> => {
  const shared = pipe(
    Arr.groupBy(services, ({ name }) => name),
    Rec.toEntries,
    Arr.filter(isShared),
  );
  return Arr.match(shared, {
    onEmpty: () => Effect.void,
    onNonEmpty: (clashes) => Effect.fail(failure(clashes)),
  });
};
