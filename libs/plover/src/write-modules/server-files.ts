import {
  Array as Arr,
  Effect,
  FileSystem,
  Option,
  Order,
  Path,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { PlatformError } from "effect";
import { Visitor } from "vite/rolldown/utils";
import type { ESTree } from "vite/rolldown/utils";

import { viteId } from "#/app-files/index.ts";
import { parseSource } from "#/parse-source/index.ts";

/**
 * @hime5 plover.server-files.server-file-globs
 * @internal
 */
export const SERVER_FILE_GLOBS: readonly string[] = ["**/*.server.ts", "**/*.server.tsx"];

/** @internal */
export const isServerFilePath = (file: string): boolean =>
  Str.endsWith(".server.ts")(file) || Str.endsWith(".server.tsx")(file);

/** @hime5 plover.server-files.node-modules */
const NODE_MODULES = "node_modules";

/**
 * @hime5 plover.server-files.service-import
 * @internal
 */
export interface ServiceImport {
  readonly source: string;
  readonly name: string;
}

/**
 * @hime5 plover.split-build.server-files.server-file
 * @internal
 */
export interface ServerFile {
  readonly file: string;
  readonly layers: readonly string[];
  readonly services: readonly ServiceImport[];
}

const taggedError = Schema.TaggedError;

/** @internal */
export class ServerFileError extends taggedError<
  ServerFileError,
  { readonly brand: unique symbol }
>()(
  "ServerFileError",
  { file: Schema.String, message: Schema.String },
  { identifier: "ServerFileError" },
) {}

type Span = Readonly<Pick<ESTree.Expression, "start" | "end">>;

/** @hime5 plover.server-files.implemented */
interface Implemented {
  readonly local: string;
  readonly call: Span;
}

/** @hime5 plover.server-files.exported */
interface Exported {
  readonly name: string;
  readonly init: Span;
}

/** @hime5 plover.server-files.scanned */
interface Scanned {
  readonly imports: ReadonlyMap<string, ServiceImport>;
  readonly implemented: readonly Implemented[];
  readonly exported: readonly Exported[];
}

const importedName = (specifier: ESTree.ImportDeclarationSpecifier): string => {
  if (specifier.type === "ImportDefaultSpecifier") {
    return "default";
  }
  if (specifier.type === "ImportNamespaceSpecifier") {
    return "*";
  }
  if (specifier.imported.type === "Identifier") {
    return specifier.imported.name;
  }
  return specifier.imported.value;
};

const implementedName = (node: ESTree.CallExpression): Option.Option<string> => {
  const { callee } = node;
  if (
    callee.type === "MemberExpression" &&
    !callee.computed &&
    callee.property.type === "Identifier" &&
    callee.property.name === "toLayer" &&
    callee.object.type === "Identifier"
  ) {
    return Option.some(callee.object.name);
  }
  return Option.none();
};

const exportedOf = (declaration: ESTree.Declaration | null): readonly Exported[] => {
  if (declaration === null) {
    return [];
  }
  if (declaration.type !== "VariableDeclaration") {
    return [];
  }
  return pipe(
    declaration.declarations,
    Arr.flatMap(({ id, init }) => {
      if (id.type !== "Identifier" || init === null) {
        return [];
      }
      return [{ name: id.name, init }];
    }),
  );
};

const scanProgram = (program: ESTree.Program): Scanned => {
  const imports = new Map<string, ServiceImport>();
  const implemented: Implemented[] = [];
  const exported: Exported[] = [];
  new Visitor({
    ImportDeclaration: (node): void => {
      for (const specifier of node.specifiers) {
        imports.set(specifier.local.name, {
          source: node.source.value,
          name: importedName(specifier),
        });
      }
    },
    ExportNamedDeclaration: (node): void => {
      exported.push(...exportedOf(node.declaration));
    },
    CallExpression: (node): void => {
      for (const local of Option.toArray(implementedName(node))) {
        implemented.push({ local, call: node });
      }
    },
  }).visit(program);
  return { imports, implemented, exported };
};

const failure = (file: string, message: string): ServerFileError =>
  ServerFileError.make({ file, message });

const serviceOf =
  (file: string, { imports }: Scanned) =>
  ({ local }: Implemented): Effect.Effect<ServiceImport, ServerFileError> =>
    pipe(
      Option.fromNullishOr(imports.get(local)),
      Option.filter(({ name }) => name !== "*"),
      Effect.fromOption,
      Effect.mapError(() =>
        failure(
          file,
          `${local}.toLayer implements a service that is not imported by name. Define ${local} in a module the browser can import, and import it here.`,
        ),
      ),
    );

const inside =
  ({ call: { start, end } }: Implemented) =>
  (outer: Span): boolean =>
    outer.start <= start && end <= outer.end;

const layerOf =
  (file: string, { exported }: Scanned) =>
  (call: Implemented): Effect.Effect<string, ServerFileError> =>
    pipe(
      Arr.findFirst(exported, ({ init }) => inside(call)(init)),
      Option.map(({ name }) => name),
      Effect.fromOption,
      Effect.mapError(() =>
        failure(
          file,
          `${call.local}.toLayer is not part of an exported const. Export the layer, as in export const ${call.local}Live = ${call.local}.toLayer(...).`,
        ),
      ),
    );

const serverFileOf = (file: string, scanned: Scanned): Effect.Effect<ServerFile, ServerFileError> =>
  Effect.all(
    {
      layers: Effect.forEach(scanned.implemented, layerOf(file, scanned), { concurrency: 1 }),
      services: Effect.forEach(scanned.implemented, serviceOf(file, scanned), { concurrency: 1 }),
    },
    { concurrency: 1 },
  ).pipe(Effect.map(({ layers, services }) => ({ file, layers: Arr.dedupe(layers), services })));

const parseFailure = (file: string, messages: readonly string[]): ServerFileError =>
  failure(file, pipe(messages, Arr.join("\n")));

/** @internal */
export const parseServerFile = ({
  file,
  code,
}: Readonly<{ file: string; code: string }>): Effect.Effect<ServerFile, ServerFileError> =>
  parseSource(file, code).pipe(
    Effect.flatMap((parsed) => {
      if (Arr.isReadonlyArrayNonEmpty(parsed.errors)) {
        const messages = pipe(
          parsed.errors,
          Arr.map(({ message }) => message),
        );
        return Effect.fail(parseFailure(file, messages));
      }
      return serverFileOf(file, scanProgram(parsed.program));
    }),
  );

const isServerFile = (relative: string): boolean =>
  isServerFilePath(relative) && !pipe(relative, Str.split("/"), Arr.contains(NODE_MODULES));

/** @internal */
export const scanServerFiles = ({
  directory,
  entry,
}: Readonly<{ directory: string; entry: string }>): Effect.Effect<
  readonly ServerFile[],
  ServerFileError | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* scan() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const entries = yield* fs.readDirectory(directory, { recursive: true });
    const found = pipe(
      entries,
      Arr.map(viteId),
      Arr.filter(isServerFile),
      Arr.map((relative) => viteId(path.join(directory, relative))),
      Arr.filter((file) => file !== viteId(entry)),
    );
    return yield* Effect.forEach(
      Arr.sort(found, Order.String),
      (file) =>
        fs.readFileString(file).pipe(Effect.flatMap((code) => parseServerFile({ file, code }))),
      { concurrency: 1 },
    );
  });
