import { createRequire } from "node:module";

import { SCRIPT_EXTENSIONS } from "@r_masseater/glossary";
import { hasExtension } from "@r_masseater/quinvaro";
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
import { Command } from "effect/cli";
import { Visitor, parse } from "vite/rolldown/utils";
import type { ESTree, ParserOptions } from "vite/rolldown/utils";

import { isForbiddenBrowserSpecifier } from "./client-guard.ts";
import { isServerFilePath } from "./server-files.ts";

/** @hime5 plover.browser-imports.node-modules-segment */
const NODE_MODULES_SEGMENT = "/node_modules/";

/** @hime5 plover.browser-imports.followed-node-modules */
const FOLLOWED_NODE_MODULES = ["/@r_masseater/"] as const;

/** @hime5 plover.browser-imports.apps-dir */
const APPS_DIR = "apps";

/** @hime5 plover.browser-imports.entry-candidates */
const ENTRY_CANDIDATES = ["src/app.ts", "src/main.tsx"] as const;

/** @hime5 plover.browser-imports.repository-from-here */
const REPOSITORY_FROM_HERE = "../../../..";

/**
 * @hime5 plover.browser-imports.violation
 * @internal
 */
export interface BrowserImportViolation {
  readonly entry: string;
  readonly specifier: string;
  readonly chain: readonly string[];
}

const isScriptFile = hasExtension(SCRIPT_EXTENSIONS);

const shouldTraverse = (file: string): boolean => {
  if (!isScriptFile(file)) {
    return false;
  }
  if (!Str.includes(NODE_MODULES_SEGMENT)(file)) {
    return true;
  }
  return pipe(
    FOLLOWED_NODE_MODULES,
    Arr.some((segment) => Str.includes(segment)(file)),
  );
};

const langOf = (file: string): NonNullable<ParserOptions["lang"]> => {
  if (Str.endsWith(".tsx")(file)) {
    return "tsx";
  }
  if (Str.endsWith(".ts")(file) || Str.endsWith(".mts")(file)) {
    return "ts";
  }
  if (Str.endsWith(".jsx")(file)) {
    return "jsx";
  }
  return "js";
};

const hasRuntimeImportSpecifier = (node: ESTree.ImportDeclaration): boolean => {
  if (node.importKind === "type") {
    return false;
  }
  if (Arr.isReadonlyArrayEmpty(node.specifiers)) {
    return true;
  }
  return pipe(
    node.specifiers,
    Arr.some(
      (specifier) => specifier.type !== "ImportSpecifier" || specifier.importKind !== "type",
    ),
  );
};

const hasRuntimeExportSpecifier = (node: ESTree.ExportNamedDeclaration): boolean => {
  if (node.exportKind === "type" || node.source === null) {
    return false;
  }
  if (Arr.isReadonlyArrayEmpty(node.specifiers)) {
    return true;
  }
  return pipe(
    node.specifiers,
    Arr.some((specifier) => specifier.exportKind !== "type"),
  );
};

const extractRuntimeSpecifiers = (file: string, code: string): Effect.Effect<readonly string[]> =>
  Effect.promise(() => parse(file, code, { lang: langOf(file), sourceType: "module" })).pipe(
    Effect.map((parsed) => {
      const found: string[] = [];
      new Visitor({
        ImportDeclaration: (node): void => {
          if (hasRuntimeImportSpecifier(node)) {
            found.push(node.source.value);
          }
        },
        ExportNamedDeclaration: (node): void => {
          if (hasRuntimeExportSpecifier(node) && node.source !== null) {
            found.push(node.source.value);
          }
        },
        ExportAllDeclaration: (node): void => {
          if (node.exportKind !== "type") {
            found.push(node.source.value);
          }
        },
        ImportExpression: (node): void => {
          if (node.source.type === "Literal" && Str.isString(node.source.value)) {
            found.push(node.source.value);
          }
        },
      }).visit(parsed.program);
      return Arr.dedupe(found);
    }),
  );

const resolveSpecifier = (
  fromFile: string,
  specifier: string,
): Effect.Effect<Option.Option<string>> =>
  Effect.try({
    try: () => createRequire(fromFile).resolve(specifier),
    catch: () => "unresolved",
  }).pipe(Effect.option);

/** @hime5 plover.browser-imports.visit-node */
interface VisitNode {
  readonly file: string;
  readonly chain: readonly string[];
}

/** @hime5 plover.browser-imports.scan-step */
interface ScanStep {
  readonly next: readonly VisitNode[];
  readonly violations: readonly BrowserImportViolation[];
}

/** @hime5 plover.browser-imports.empty-step */
const EMPTY_STEP: ScanStep = { next: [], violations: [] };

const classifyResolved = (entry: string, current: VisitNode, target: string): ScanStep => {
  if (isServerFilePath(target)) {
    return {
      next: [],
      violations: [{ entry, specifier: target, chain: [...current.chain, target] }],
    };
  }
  if (shouldTraverse(target)) {
    return { next: [{ file: target, chain: [...current.chain, target] }], violations: [] };
  }
  return EMPTY_STEP;
};

const classifySpecifier = (
  entry: string,
  current: VisitNode,
  specifier: string,
): Effect.Effect<ScanStep> =>
  Effect.gen(function* classify() {
    if (isForbiddenBrowserSpecifier(specifier)) {
      return {
        next: [],
        violations: [{ entry, specifier, chain: [...current.chain, specifier] }],
      };
    }
    const resolved = yield* resolveSpecifier(current.file, specifier);
    return Option.match(resolved, {
      onNone: () => EMPTY_STEP,
      onSome: (target) => classifyResolved(entry, current, target),
    });
  });

const scanFile = (
  entry: string,
  current: VisitNode,
): Effect.Effect<ScanStep, never, FileSystem.FileSystem> =>
  Effect.gen(function* visit() {
    const fs = yield* FileSystem.FileSystem;
    const content = yield* fs.readFileString(current.file).pipe(Effect.option);
    if (Option.isNone(content)) {
      return EMPTY_STEP;
    }
    const specifiers = yield* extractRuntimeSpecifiers(current.file, content.value);
    const steps = yield* Effect.forEach(
      specifiers,
      (specifier) => classifySpecifier(entry, current, specifier),
      { concurrency: 1 },
    );
    return {
      next: pipe(
        steps,
        Arr.flatMap(({ next }) => next),
      ),
      violations: pipe(
        steps,
        Arr.flatMap(({ violations }) => violations),
      ),
    };
  });

const scanFrontier = (
  entry: string,
  frontier: readonly VisitNode[],
  visited: ReadonlySet<string>,
): Effect.Effect<readonly BrowserImportViolation[], never, FileSystem.FileSystem> =>
  Effect.gen(function* walk() {
    if (Arr.isReadonlyArrayEmpty(frontier)) {
      return [];
    }
    const steps = yield* Effect.forEach(frontier, (node) => scanFile(entry, node), {
      concurrency: 1,
    });
    const violations = pipe(
      steps,
      Arr.flatMap((step) => step.violations),
    );
    const nextNodes = pipe(
      steps,
      Arr.flatMap((step) => step.next),
      Arr.filter((node) => !visited.has(node.file)),
      Arr.dedupeWith((left, right) => left.file === right.file),
    );
    const nextVisited = new Set<string>([
      ...visited,
      ...pipe(
        nextNodes,
        Arr.map((node) => node.file),
      ),
    ]);
    const rest = yield* scanFrontier(entry, nextNodes, nextVisited);
    return [...violations, ...rest];
  });

const scanEntry = (
  entry: string,
): Effect.Effect<readonly BrowserImportViolation[], never, FileSystem.FileSystem> =>
  scanFrontier(entry, [{ file: entry, chain: [entry] }], new Set<string>([entry]));

/** @internal */
export const findBrowserImportViolations = (
  entries: readonly string[],
): Effect.Effect<readonly BrowserImportViolation[], never, FileSystem.FileSystem> =>
  Effect.forEach(entries, scanEntry, { concurrency: 1 }).pipe(Effect.map(Arr.flatten));

/** @internal */
export const formatBrowserImportViolations = (
  root: string,
  violations: readonly BrowserImportViolation[],
): Effect.Effect<string, never, Path.Path> =>
  Effect.gen(function* format() {
    const path = yield* Path.Path;
    const formatItem = (item: string): string => {
      if (Str.startsWith("/")(item)) {
        return path.relative(root, item);
      }
      return item;
    };
    return pipe(
      violations,
      Arr.map(
        ({ specifier, chain }) =>
          `Forbidden browser import ${formatItem(specifier)}: ${pipe(chain, Arr.map(formatItem), Arr.join(" -> "))}`,
      ),
      Arr.join("\n"),
    );
  });

const existingEntriesOf = (
  appDir: string,
): Effect.Effect<readonly string[], never, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* find() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const found: string[] = [];
    for (const candidate of ENTRY_CANDIDATES) {
      const full = path.join(appDir, candidate);
      if (yield* fs.exists(full).pipe(Effect.orElseSucceed(() => false))) {
        found.push(full);
      }
    }
    return found;
  });

const discoverEntries = (
  root: string,
): Effect.Effect<readonly string[], never, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* discover() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const appsRoot = path.join(root, APPS_DIR);
    const names = yield* fs
      .readDirectory(appsRoot)
      .pipe(Effect.orElseSucceed((): readonly string[] => []));
    const dirs = pipe(
      names,
      Arr.map((name) => path.join(appsRoot, name)),
    );
    return yield* Effect.forEach(dirs, existingEntriesOf, { concurrency: 1 }).pipe(
      Effect.map(Arr.flatten),
    );
  });

const taggedError = Schema.TaggedError;

class ForbiddenBrowserImports extends taggedError<
  ForbiddenBrowserImports,
  { readonly brand: unique symbol }
>()("ForbiddenBrowserImports", { message: Schema.String }) {}

/**
 * @hime5 plover.browser-imports.command
 * @internal
 */
export const checkBrowserImports = Command.make(
  "check-browser-imports",
  {},
  Effect.fn(function* checkBrowserImports() {
    const path = yield* Path.Path;
    const root = path.resolve(import.meta.dirname, REPOSITORY_FROM_HERE);
    const entries = yield* discoverEntries(root);
    const violations = yield* findBrowserImportViolations(entries);
    if (Arr.isReadonlyArrayNonEmpty(violations)) {
      const message = yield* formatBrowserImportViolations(root, violations);
      return yield* ForbiddenBrowserImports.make({ message });
    }
    return yield* Effect.void;
  }),
);
