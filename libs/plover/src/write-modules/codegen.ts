import {
  Array as Arr,
  Effect,
  Option,
  Order,
  Record as Rec,
  Schema,
  String as Str,
  pipe,
} from "effect";

/**
 * @hime5 plover.codegen.resolved-service
 * @internal
 */
export interface ResolvedService {
  readonly id: string;
  readonly name: string;
  readonly source: string;
}

/**
 * @hime5 plover.codegen.layer-export
 * @internal
 */
export interface LayerExport {
  readonly file: string;
  readonly name: string;
}

/**
 * @hime5 plover.codegen.services-module
 * @internal
 */
export interface ServicesModule {
  readonly services: readonly ResolvedService[];
  readonly base: string;
  readonly service: string;
}

/**
 * @hime5 plover.codegen.server-module
 * @internal
 */
export interface ServerModule {
  readonly layers: readonly LayerExport[];
  readonly apps: readonly string[];
  readonly template: string;
  readonly pageTags: Readonly<Record<string, string>>;
  readonly version: string;
}

/**
 * @hime5 plover.codegen.types-module
 * @internal
 */
export interface TypesModule {
  readonly services: readonly ResolvedService[];
  readonly layers: readonly LayerExport[];
  readonly register: string;
  readonly entry: boolean;
  readonly routes: Option.Option<LayerExport>;
}

/** @hime5 plover.codegen.binding */
interface Binding {
  readonly source: string;
  readonly member: string;
}

/**
 * @hime5 plover.codegen.code
 * @internal
 */
export type Code = Effect.Effect<string, Schema.SchemaError>;

/** @internal */
export const literal = Schema.encodeEffect(Schema.fromJsonString(Schema.String));

/** @hime5 plover.codegen.text-record */
const TextRecord = Schema.Record(Schema.String, Schema.String).pipe(Schema.fromJsonString);

const jsonOf = Schema.encodeEffect(TextRecord);

/** @internal */
export const lines = (parts: readonly string[]): string => pipe([...parts, ""], Arr.join("\n"));

const aliases = (prefix: string, values: readonly unknown[]): readonly string[] =>
  pipe(
    values,
    Arr.map((_value, index) => `${prefix}${index}`),
  );

const typeUnion = (prefix: string, values: readonly unknown[]): string =>
  Arr.match(values, {
    onEmpty: () => "never",
    onNonEmpty: (items) =>
      pipe(
        aliases(prefix, items),
        Arr.map((alias) => `typeof ${alias}`),
        Arr.join(" | "),
      ),
  });

const serviceBindings = (services: readonly ResolvedService[]): readonly Binding[] =>
  pipe(
    services,
    Arr.map(({ id, name }, index) => ({ source: id, member: `${name} as service${index}` })),
  );

const layerBindings = (layers: readonly LayerExport[]): readonly Binding[] =>
  pipe(
    layers,
    Arr.map(({ file, name }, index) => ({ source: file, member: `${name} as server${index}` })),
  );

const routesBinding = (routes: Option.Option<LayerExport>): readonly Binding[] =>
  pipe(
    routes,
    Option.map(({ file, name }) => ({ source: file, member: `${name} as routes` })),
    Option.toArray,
  );

const importLine =
  (keyword: string) =>
  ([source, members]: readonly [string, readonly Binding[]]): Effect.Effect<
    string,
    Schema.SchemaError
  > =>
    literal(source).pipe(
      Effect.map((quoted) => {
        const names = pipe(
          members,
          Arr.map(({ member }) => member),
          Arr.join(", "),
        );
        return `import ${keyword}{ ${names} } from ${quoted};`;
      }),
    );

/** @hime5 plover.codegen.import-groups */
const IMPORT_GROUPS = ["package", "internal", "relative"];

const importGroupOf = ([source]: readonly [string, unknown]): string => {
  if (Str.startsWith(".")(source)) {
    return "relative";
  }
  if (Str.startsWith("#")(source)) {
    return "internal";
  }
  return "package";
};

const groupLines =
  (keyword: string) =>
  (group: readonly (readonly [string, readonly Binding[]])[]): Code =>
    Effect.forEach(group, importLine(keyword), { concurrency: 1 }).pipe(
      Effect.map((found) => pipe(found, Arr.join("\n"))),
    );

const importsOf = (
  bindings: readonly Binding[],
  keyword: string,
): Effect.Effect<readonly string[], Schema.SchemaError> => {
  const bySource = Rec.toEntries(Arr.groupBy(bindings, ({ source }) => source));
  const ordered = Arr.sort(
    bySource,
    Order.mapInput(Order.String, ([source]: readonly [string, unknown]) => source),
  );
  const byGroup = Arr.groupBy(ordered, importGroupOf);
  const groups = pipe(
    IMPORT_GROUPS,
    Arr.flatMap((name) => Option.toArray(Rec.get(byGroup, name))),
  );
  return Effect.forEach(groups, groupLines(keyword), { concurrency: 1 }).pipe(
    Effect.map(Arr.intersperse("")),
  );
};

/** @internal */
export const servicesModule = ({ services, base, service }: ServicesModule): Code =>
  Effect.all(
    {
      imports: importsOf(serviceBindings(services), ""),
      root: literal(base),
      name: literal(service),
    },
    { concurrency: 1 },
  ).pipe(
    Effect.map(({ imports, root, name }) =>
      lines([
        ...imports,
        `export const services = [${pipe(aliases("service", services), Arr.join(", "))}];`,
        `export const base = ${root};`,
        `export const service = ${name};`,
      ]),
    ),
  );

const appImports = (
  prefix: string,
  files: readonly string[],
): Effect.Effect<readonly string[], Schema.SchemaError> =>
  Effect.forEach(
    files,
    (file, index) =>
      literal(file).pipe(
        Effect.map((quoted) => `import { app as ${prefix}${index} } from ${quoted};`),
      ),
    { concurrency: 1 },
  );

/** @internal */
export const serverModule = ({ layers, apps, template, pageTags, version }: ServerModule): Code =>
  Effect.all(
    {
      imports: importsOf(layerBindings(layers), ""),
      defaults: appImports("app", apps),
      html: literal(template),
      tags: jsonOf(pageTags),
      built: literal(version),
    },
    { concurrency: 1 },
  ).pipe(
    Effect.map(({ imports, defaults, html, tags, built }) =>
      lines([
        ...imports,
        ...defaults,
        `export const implementations = [${pipe(aliases("server", layers), Arr.join(", "))}];`,
        `export const apps = [${pipe(aliases("app", apps), Arr.join(", "))}];`,
        `export const template = ${html};`,
        `export const pageTags = ${tags};`,
        `export const version = ${built};`,
      ]),
    ),
  );

/** @hime5 plover.codegen.server-type */
const SERVER_TYPE = 'import type { server } from "@r_masseater/plover/worker";';

/** @hime5 plover.codegen.entry-check */
const ENTRY_CHECK = [
  "",
  "type ServerOptions = Parameters<typeof server>[0];",
  "",
  "/** @internal */",
  "export type NeedsServerEntry<Needed extends true = Readonly<Record<never, never>> extends ServerOptions ? true : false> = Needed;",
];

const onlyWhen = (present: boolean, parts: readonly string[]): readonly string[] => {
  if (present) {
    return parts;
  }
  return [];
};

const unlessEntry = (entry: boolean, parts: readonly string[]): readonly string[] =>
  onlyWhen(!entry, parts);

/** @hime5 plover.codegen.app-type */
const APP_TYPE = 'import type { app } from "#/app.ts";';

/** @hime5 plover.codegen.app-routes */
const APP_ROUTES = "    readonly routes: typeof routes;";

/** @hime5 plover.codegen.site-types */
const SITE_TYPES_LINE = '/// <reference path="../../node_modules/.plover/site-config.d.ts" />';

/** @hime5 plover.codegen.app-export */
const APP_EXPORT = ["", "/** @stability experimental */", "export type App = typeof app;"];

/** @internal */
export const typesModule = ({ services, layers, register, entry, routes }: TypesModule): Code =>
  Effect.all(
    {
      imports: importsOf(
        [...serviceBindings(services), ...layerBindings(layers), ...routesBinding(routes)],
        "type ",
      ),
      target: literal(register),
    },
    { concurrency: 1 },
  ).pipe(
    Effect.map(({ imports, target }) =>
      lines([
        ...onlyWhen(Option.isSome(routes), [SITE_TYPES_LINE, ""]),
        ...Arr.match(imports, { onEmpty: () => [], onNonEmpty: (found) => [...found, ""] }),
        ...onlyWhen(Option.isSome(routes), [APP_TYPE, ""]),
        ...unlessEntry(entry, [SERVER_TYPE, ""]),
        "/** @stability experimental */",
        `export type { Register } from ${target};`,
        "",
        `declare module ${target} {`,
        "  interface Register {",
        `    readonly remote: ${typeUnion("service", services)};`,
        `    readonly server: ${typeUnion("server", layers)};`,
        ...onlyWhen(Option.isSome(routes), [APP_ROUTES]),
        "  }",
        "}",
        ...onlyWhen(Option.isSome(routes), APP_EXPORT),
        ...unlessEntry(entry, ENTRY_CHECK),
      ]),
    ),
  );
