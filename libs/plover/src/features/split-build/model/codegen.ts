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

/** @internal */
export interface ResolvedService {
  readonly id: string;
  readonly name: string;
  readonly source: string;
}

/** @internal */
export interface LayerExport {
  readonly file: string;
  readonly name: string;
}

/** @internal */
export interface ServicesModule {
  readonly services: readonly ResolvedService[];
  readonly base: string;
  readonly service: string;
}

/** @internal */
export interface ServerModule {
  readonly layers: readonly LayerExport[];
  readonly apps: readonly string[];
  readonly template: string;
}

/** @internal */
export interface TypesModule {
  readonly services: readonly ResolvedService[];
  readonly layers: readonly LayerExport[];
  readonly register: string;
  readonly entry: boolean;
  readonly app: boolean;
}

/** @internal */
export interface WorkerModule {
  readonly entry: Option.Option<string>;
  readonly server: string;
  readonly bridge: string;
  readonly service: string;
  readonly stage: string;
}

interface Binding {
  readonly source: string;
  readonly member: string;
}

/** @internal */
export type Code = Effect.Effect<string, Schema.SchemaError>;

/** @internal */
export const literal = Schema.encodeEffect(Schema.fromJsonString(Schema.String));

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
export const serverModule = ({ layers, apps, template }: ServerModule): Code =>
  Effect.all(
    {
      imports: importsOf(layerBindings(layers), ""),
      defaults: appImports("app", apps),
      html: literal(template),
    },
    { concurrency: 1 },
  ).pipe(
    Effect.map(({ imports, defaults, html }) =>
      lines([
        ...imports,
        ...defaults,
        `export const implementations = [${pipe(aliases("server", layers), Arr.join(", "))}];`,
        `export const apps = [${pipe(aliases("app", apps), Arr.join(", "))}];`,
        `export const template = ${html};`,
      ]),
    ),
  );

const entrypointOf = (
  entry: Option.Option<string>,
  server: string,
): Effect.Effect<readonly string[], Schema.SchemaError> =>
  Option.match(entry, {
    onNone: () =>
      literal(server).pipe(
        Effect.map((quoted) => [
          `import { server } from ${quoted};`,
          "",
          "const entrypoint = server({});",
        ]),
      ),
    onSome: (file) =>
      literal(file).pipe(
        Effect.map((quoted) => [`import { worker as entrypoint } from ${quoted};`]),
      ),
  });

/** @internal */
export const workerModule = ({ entry, server, bridge, service, stage }: WorkerModule): Code =>
  Effect.all(
    {
      app: entrypointOf(entry, server),
      runtime: literal(bridge),
      name: literal(service),
      phase: literal(stage),
    },
    { concurrency: 1 },
  ).pipe(
    Effect.map(({ app, runtime, name, phase }) =>
      lines([
        'import { WorkerEntrypoint } from "cloudflare:workers";',
        `import { makeWorkerBridge } from ${runtime};`,
        ...app,
        "",
        `const stack = { name: ${name}, stage: ${phase} };`,
        "export default makeWorkerBridge(WorkerEntrypoint, { entrypoint, stack });",
      ]),
    ),
  );

const ENTRY_CHECK = [
  "",
  "type Unprovided<Needed extends true> = Needed;",
  "",
  "/** @internal */",
  "export type NeedsServerEntry = Unprovided<[Needs] extends [never] ? true : false>;",
];

const onlyWhen = (present: boolean, parts: readonly string[]): readonly string[] => {
  if (present) {
    return parts;
  }
  return [];
};

const unlessEntry = (entry: boolean, parts: readonly string[]): readonly string[] =>
  onlyWhen(!entry, parts);

const APP_TYPE = 'import type { app } from "#/app/app.ts";';

const APP_EXPORT = ["", "/** @stability experimental */", "export type App = typeof app;"];

/** @internal */
export const typesModule = ({ services, layers, register, entry, app }: TypesModule): Code =>
  Effect.all(
    {
      imports: importsOf([...serviceBindings(services), ...layerBindings(layers)], "type "),
      target: literal(register),
    },
    { concurrency: 1 },
  ).pipe(
    Effect.map(({ imports, target }) =>
      lines([
        ...Arr.match(imports, { onEmpty: () => [], onNonEmpty: (found) => [...found, ""] }),
        ...onlyWhen(app, [APP_TYPE, ""]),
        ...unlessEntry(entry, [`import type { Needs } from ${target};`, ""]),
        "/** @stability experimental */",
        `export type { Register } from ${target};`,
        "",
        `declare module ${target} {`,
        "  interface Register {",
        `    readonly remote: ${typeUnion("service", services)};`,
        `    readonly server: ${typeUnion("server", layers)};`,
        "  }",
        "}",
        ...onlyWhen(app, APP_EXPORT),
        ...unlessEntry(entry, ENTRY_CHECK),
      ]),
    ),
  );
