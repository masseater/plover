import { findPackageJSON } from "node:module";

import { Array as Arr, Effect, FileSystem, Option, Path, Predicate, Schema, pipe } from "effect";
import type { Plugin } from "vite-plus";
import { Visitor } from "vite/rolldown/utils";
import type { ESTree } from "vite/rolldown/utils";

import { SOURCE } from "./app-files.ts";
import { BuildError } from "./build-error.ts";
import { run } from "./load-sources.ts";
import { keyName } from "./parse-source.ts";
import { sourceGate } from "./source-gate.ts";
import type { Finding, Gate } from "./source-gate.ts";
import {
  DOM_LOOK,
  PARTS_ENTRY,
  SHEETS,
  STYLE_SHEET,
  domLookFinding,
  REPLACEMENTS,
  loadFindings,
  lookFinding,
  tagFinding,
} from "./theme-findings.ts";
import type { Loading } from "./theme-findings.ts";

/** @hime5 plover.design-system-only.look-methods */
const LOOK_METHODS: ReadonlySet<string> = new Set(["class", "style"]);

/** @hime5 plover.design-system-only.look-attributes */
const LOOK_ATTRIBUTES: ReadonlySet<string> = new Set(["class", "className", "style"]);

/** @hime5 plover.design-system-only.dom-look-members */
const DOM_LOOK_MEMBERS: ReadonlySet<string> = new Set(["className", "classList"]);

/** @hime5 plover.design-system-only.builder */
const BUILDER = "html";

const objectKeys = (node: ESTree.Node): readonly ESTree.Node[] => {
  if (node.type !== "ObjectExpression") {
    return [];
  }
  return pipe(
    node.properties,
    Arr.filter((property): property is ESTree.ObjectProperty => property.type === "Property"),
    Arr.map((property) => property.key),
  );
};

const methodFindings = (at: number, method: Option.Option<string>): readonly Finding[] =>
  pipe(
    method,
    Option.filter((name) => LOOK_METHODS.has(name)),
    Option.map((name) => lookFinding(at, `.${name}()`)),
    Option.toArray,
  );

const attrFindings = (
  at: number,
  method: Option.Option<string>,
  first: Option.Option<ESTree.Node>,
): readonly Finding[] =>
  pipe(
    first,
    Option.filter(() => Option.contains(method, "attr")),
    Option.flatMap(keyName),
    Option.filter((name) => LOOK_ATTRIBUTES.has(name)),
    Option.map((name) => lookFinding(at, `.attr("${name}")`)),
    Option.toArray,
  );

const attrsFindings = (
  at: number,
  method: Option.Option<string>,
  first: Option.Option<ESTree.Node>,
): readonly Finding[] =>
  pipe(
    first,
    Option.filter(() => Option.contains(method, "attrs")),
    Option.match({ onNone: (): readonly ESTree.Node[] => [], onSome: objectKeys }),
    Arr.flatMap((key) => Option.toArray(keyName(key))),
    Arr.filter((name) => LOOK_ATTRIBUTES.has(name)),
    Arr.map((name) => lookFinding(at, `.attrs({ ${name} })`)),
  );

const literalOf = (node: ESTree.Node): Option.Option<string> => {
  if (node.type === "Literal" && Predicate.isString(node.value)) {
    return Option.some(node.value);
  }
  return Option.none();
};

const setAttributeFindings = (
  at: number,
  method: Option.Option<string>,
  first: Option.Option<ESTree.Node>,
): readonly Finding[] =>
  pipe(
    first,
    Option.filter(() => Option.contains(method, "setAttribute")),
    Option.flatMap(literalOf),
    Option.filter((name) => LOOK_ATTRIBUTES.has(name)),
    Option.map((name) => domLookFinding(at, `setAttribute("${name}")`)),
    Option.toArray,
  );

const createdFindings = (
  at: number,
  method: Option.Option<string>,
  first: Option.Option<ESTree.Node>,
): readonly Finding[] =>
  pipe(
    first,
    Option.filter(() => Option.contains(method, "createElement")),
    Option.flatMap(literalOf),
    Option.filter((tag) => REPLACEMENTS.has(tag)),
    Option.map((tag) => tagFinding(at, tag)),
    Option.toArray,
  );

const callFindings = (call: ESTree.CallExpression): readonly Finding[] => {
  if (call.callee.type !== "MemberExpression" || call.callee.computed) {
    return [];
  }
  const method = keyName(call.callee.property);
  const first = Arr.head(call.arguments);
  return [
    ...methodFindings(call.start, method),
    ...attrFindings(call.start, method, first),
    ...attrsFindings(call.start, method, first),
    ...setAttributeFindings(call.start, method, first),
    ...createdFindings(call.start, method, first),
  ];
};

const domMemberFindings = (node: ESTree.MemberExpression): readonly Finding[] => {
  if (node.computed) {
    return [];
  }
  const own = pipe(
    keyName(node.property),
    Option.filter((name) => DOM_LOOK_MEMBERS.has(name)),
    Option.map((name) => domLookFinding(node.start, `.${name}`)),
    Option.toArray,
  );
  const { object } = node;
  const styled =
    object.type === "MemberExpression" &&
    !object.computed &&
    Option.contains(keyName(object.property), "style");
  return [...own, ...Arr.filter([domLookFinding(object.start, ".style")], () => styled)];
};

const memberFinding = (
  node: ESTree.MemberExpression,
  handed: ReadonlySet<number>,
): readonly Finding[] => {
  if (
    node.computed ||
    node.object.type !== "Identifier" ||
    node.object.name !== BUILDER ||
    handed.has(node.start)
  ) {
    return [];
  }
  return pipe(
    keyName(node.property),
    Option.filter((tag) => REPLACEMENTS.has(tag)),
    Option.map((tag) => tagFinding(node.start, tag)),
    Option.toArray,
  );
};

const bound = (pattern: ESTree.Node): readonly string[] => {
  if (pattern.type === "Identifier") {
    return [pattern.name];
  }
  if (pattern.type === "ObjectPattern") {
    return pipe(
      pattern.properties,
      Arr.flatMap((property): readonly string[] => {
        if (property.type === "Property") {
          return bound(property.value);
        }
        return [];
      }),
    );
  }
  return [];
};

const viewParameters = (
  property: ESTree.ObjectProperty | ESTree.ObjectMethodProperty,
): readonly string[] => {
  const { value } = property;
  const isView = Option.contains(keyName(property.key), "view");
  if (
    !isView ||
    (value.type !== "ArrowFunctionExpression" && value.type !== "FunctionExpression")
  ) {
    return [];
  }
  return pipe(value.params, Arr.flatMap(bound));
};

const holderOf = (callee: ESTree.Node): Option.Option<string> => {
  if (callee.type === "Identifier") {
    return Option.some(callee.name);
  }
  if (callee.type === "MemberExpression" && callee.object.type === "Identifier") {
    return Option.some(callee.object.name);
  }
  return Option.none();
};

const elementOf = (node: ESTree.Node): Option.Option<ESTree.MemberExpression> => {
  if (node.type === "MemberExpression") {
    if (node.object.type === "Identifier" && node.object.name === BUILDER) {
      return Option.some(node);
    }
    return elementOf(node.object);
  }
  if (node.type === "CallExpression") {
    return elementOf(node.callee);
  }
  if (node.type === "ObjectExpression") {
    return pipe(
      node.properties,
      Arr.findFirst(
        (property): property is ESTree.ObjectProperty =>
          property.type === "Property" && Option.contains(keyName(property.key), "element"),
      ),
      Option.flatMap((property) => elementOf(property.value)),
    );
  }
  return Option.none();
};

const handedElements = (program: ESTree.Program): ReadonlySet<number> => {
  const holders = new Set<string>();
  new Visitor({
    ObjectExpression: (node): void => {
      for (const property of node.properties) {
        if (property.type === "Property") {
          for (const name of viewParameters(property)) {
            holders.add(name);
          }
        }
      }
    },
  }).visit(program);
  const handed = new Set<number>();
  new Visitor({
    CallExpression: (node): void => {
      const fromHolder = Option.exists(holderOf(node.callee), (name) => holders.has(name));
      const handedElement = pipe(
        Arr.head(node.arguments),
        Option.filter(() => fromHolder),
        Option.flatMap(elementOf),
      );
      if (Option.isSome(handedElement)) {
        handed.add(handedElement.value.start);
      }
    },
  }).visit(program);
  return handed;
};

/** @internal */
export const designFindings = (program: ESTree.Program): readonly Finding[] => {
  const found: Finding[] = [];
  const handed = handedElements(program);
  const imported = (node: Loading): void => {
    found.push(...loadFindings(node));
  };
  new Visitor({
    ImportDeclaration: (node): void => {
      imported(node);
    },
    ExportNamedDeclaration: (node): void => {
      imported(node);
    },
    ExportAllDeclaration: (node): void => {
      imported(node);
    },
    ImportExpression: (node): void => {
      imported(node);
    },
    CallExpression: (node): void => {
      found.push(...callFindings(node));
    },
    MemberExpression: (node): void => {
      found.push(...memberFinding(node, handed), ...domMemberFindings(node));
    },
  }).visit(program);
  return found;
};

/** @hime5 plover.design-system-only.plover-field */
const PloverField = Schema.Struct({ widget: Schema.optional(Schema.Boolean) });

/** @hime5 plover.design-system-only.widget-manifest */
const WidgetManifest = Schema.fromJsonString(
  Schema.Struct({ plover: Schema.optional(PloverField) }),
);

const decodeWidget = Schema.decodeUnknownEffect(WidgetManifest);

const packageOf = (file: string): Effect.Effect<Option.Option<string>> =>
  Effect.try({ try: () => findPackageJSON(file, file), catch: Option.none }).pipe(
    Effect.map(Option.fromUndefinedOr),
    Effect.orElseSucceed(Option.none),
  );

/** @internal */
export const paintsItself = (
  file: string,
): Effect.Effect<boolean, never, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* declared() {
    const fs = yield* FileSystem.FileSystem;
    const manifest = yield* packageOf(file);
    return yield* Option.match(manifest, {
      onNone: () => Effect.succeed(false),
      onSome: (found) =>
        fs.readFileString(found).pipe(
          Effect.flatMap(decodeWidget),
          Effect.map(({ plover }) =>
            pipe(
              Option.fromUndefinedOr(plover),
              Option.exists(({ widget }) => widget === true),
            ),
          ),
          Effect.orElseSucceed(() => false),
        ),
    });
  });

/**
 * @hime5 plover.design-system-only.design-gate
 * @internal
 */
export const designGate: Gate = {
  name: "plover:design-system-only",
  contract:
    "Pages use only the generated design system of @r_masseater/plover/ui: no effect/ui/kit import, raw HTML element, .class() or hand-written stylesheet.",
  reach: "workspace",
  findings: designFindings,
  allowed: (file) =>
    paintsItself(file).pipe(
      Effect.map(
        (widget): ReadonlySet<string> => new Set(Arr.filter([STYLE_SHEET, DOM_LOOK], () => widget)),
      ),
    ),
};

/** @internal */
export const handWrittenSheets = (
  root: string,
): Effect.Effect<readonly string[], never, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* sheets() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const source = path.join(root, SOURCE);
    const files = yield* fs
      .readDirectory(source, { recursive: true })
      .pipe(Effect.orElseSucceed((): readonly string[] => []));
    return pipe(
      files,
      Arr.filter((file) => SHEETS.has(path.extname(file))),
      Arr.map((file) => path.join(SOURCE, file)),
    );
  });

/** @internal */
export const designSystemOnly = (
  sheets: (
    root: string,
  ) => Effect.Effect<readonly string[], never, FileSystem.FileSystem | Path.Path>,
): readonly Plugin[] => [
  sourceGate(designGate),
  {
    name: "plover:design-system-only-sheets",
    buildStart(): Promise<void> {
      return run(
        sheets(this.environment.config.root).pipe(
          Effect.filterOrFail(Arr.isReadonlyArrayEmpty, (found) =>
            BuildError.make({
              message: `${Arr.join(found, ", ")} [plover/design-system-only/style-sheet] A hand-written style sheet bypasses the theme of the app. Move its colors into defineTheme in src/theme.ts and its layout into the parts of ${PARTS_ENTRY}, then delete it.`,
            }),
          ),
          Effect.catchTag("BuildError", ({ message }) => Effect.sync(() => this.error(message))),
          Effect.asVoid,
        ),
      );
    },
  },
];
