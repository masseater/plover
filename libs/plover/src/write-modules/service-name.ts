import { PACKAGE_JSON_FILE } from "@r_masseater/glossary";
import { Effect, FileSystem, Path, Schema } from "effect";
import type { PlatformError } from "effect";

const decodePackage = Schema.decodeUnknownEffect(
  Schema.fromJsonString(Schema.Struct({ name: Schema.String })),
);

/** @internal */
export const serviceNameOf = Effect.fnUntraced(function* serviceNameOf(
  root: string,
): Effect.fn.Return<
  string,
  PlatformError.PlatformError | Schema.SchemaError,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fs.readFileString(path.join(root, PACKAGE_JSON_FILE));
  const { name } = yield* decodePackage(text);
  return name;
});
