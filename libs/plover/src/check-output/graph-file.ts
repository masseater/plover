import { AppGraph } from "@r_masseater/plover-model/app-graph";
import type { AppGraphOf } from "@r_masseater/plover-model/app-graph";
import {
  Array as Arr,
  Effect,
  FileSystem,
  Option,
  Path,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { PlatformError } from "effect";

import { DIST } from "#/build-files/index.ts";
import type { Files } from "#/build-files/index.ts";

/**
 * @hime5 plover.graph-file.graph-file
 * @internal
 */
export const GRAPH_FILE = "plover-graph.json";

/** @hime5 plover.graph-file.migrations */
const MIGRATIONS = "drizzle";

/** @hime5 plover.graph-file.snapshot */
const SNAPSHOT = "snapshot.json";

/** @hime5 plover.graph-file.snapshot-schema */
const Snapshot = Schema.Struct({
  ddl: Schema.Array(Schema.Struct({ name: Schema.String, entityType: Schema.String })),
});

const decodeSnapshot = Schema.decodeUnknownEffect(Schema.fromJsonString(Snapshot));

const encodeGraph = Schema.encodeEffect(Schema.fromJsonString(AppGraph));

const decodeGraph = Schema.decodeUnknownEffect(AppGraph);

const latestSnapshot = (
  root: string,
): Effect.Effect<Option.Option<string>, PlatformError.PlatformError, Files> =>
  Effect.gen(function* latest() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const directory = path.join(root, MIGRATIONS);
    if (!(yield* fs.exists(directory))) {
      return Option.none();
    }
    const names = yield* fs.readDirectory(directory);
    const found = pipe(
      Arr.sort(names, Str.Order),
      Arr.last,
      Option.map((name) => path.join(directory, name, SNAPSHOT)),
    );
    if (Option.isNone(found) || !(yield* fs.exists(found.value))) {
      return Option.none();
    }
    return found;
  });

const tablesIn = (
  root: string,
): Effect.Effect<readonly string[], PlatformError.PlatformError | Schema.SchemaError, Files> =>
  Effect.gen(function* tables() {
    const fs = yield* FileSystem.FileSystem;
    const latest = yield* latestSnapshot(root);
    if (Option.isNone(latest)) {
      return [];
    }
    const snapshot = yield* fs.readFileString(latest.value).pipe(Effect.flatMap(decodeSnapshot));
    return pipe(
      snapshot.ddl,
      Arr.filter(({ entityType }) => entityType === "tables"),
      Arr.map(({ name }) => name),
    );
  });

/**
 * @hime5 plover.graph-file.undrawn
 * @internal
 */
export interface Undrawn {
  readonly graph: unknown;
  readonly optOut: AppGraphOf["optOut"];
}

/** @internal */
export const graphWritten = (
  root: string,
  { graph, optOut }: Undrawn,
): Effect.Effect<AppGraphOf, PlatformError.PlatformError | Schema.SchemaError, Files> =>
  Effect.gen(function* written() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const decoded = yield* decodeGraph(graph);
    const tables = yield* tablesIn(root);
    const drawn = { ...decoded, tables, optOut };
    const text = yield* encodeGraph(drawn);
    yield* fs.writeFileString(path.join(root, DIST, GRAPH_FILE), text);
    return drawn;
  });
