import { Array as Arr, Option, String as Str, pipe } from "effect";
import type { DevEnvironment } from "vite-plus";

/**
 * @hime5 plover.act-helpers.act-suffix
 * @internal
 */
export const ACT_SUFFIX = ".act.ts";

type Modules = Pick<DevEnvironment["moduleGraph"], "getModuleById">;

/** @internal */
export const importersIn =
  (graph: Modules) =>
  (id: string): readonly string[] =>
    pipe(
      Option.fromUndefinedOr(graph.getModuleById(id)),
      Option.match({ onNone: () => [], onSome: ({ importers }) => Arr.fromIterable(importers) }),
      Arr.flatMap((importer) => Arr.fromNullishOr(importer.id)),
    );

/** @internal */
export const servesOnlyActs = (
  importersOf: (id: string) => readonly string[],
  id: string,
): boolean => {
  const seen = new Set<string>();
  const serves = (file: string): boolean => {
    if (Str.endsWith(ACT_SUFFIX)(file) || seen.has(file)) {
      return true;
    }
    seen.add(file);
    const importers = importersOf(file);
    return Arr.isReadonlyArrayNonEmpty(importers) && pipe(importers, Arr.every(serves));
  };
  return serves(id);
};
