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
  readonly template: string;
}

/** @internal */
export interface TypesModule {
  readonly services: readonly ResolvedService[];
  readonly layers: readonly LayerExport[];
  readonly register: string;
}

/** @internal */
export interface WorkerModule {
  readonly entry: string;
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

const literal = Schema.encodeEffect(Schema.fromJsonString(Schema.String));

const lines = (parts: readonly string[]): string => pipe([...parts, ""], Arr.join("\n"));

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

/** @internal */
export const serverModule = ({ layers, template }: ServerModule): Code =>
  Effect.all(
    { imports: importsOf(layerBindings(layers), ""), html: literal(template) },
    { concurrency: 1 },
  ).pipe(
    Effect.map(({ imports, html }) =>
      lines([
        ...imports,
        `export const implementations = [${pipe(aliases("server", layers), Arr.join(", "))}];`,
        `export const template = ${html};`,
      ]),
    ),
  );

/** @internal */
export const workerModule = ({ entry, bridge, service, stage }: WorkerModule): Code =>
  Effect.all(
    {
      app: literal(entry),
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
        `import { worker as entrypoint } from ${app};`,
        "",
        `const stack = { name: ${name}, stage: ${phase} };`,
        "export default makeWorkerBridge(WorkerEntrypoint, { entrypoint, stack });",
      ]),
    ),
  );

/** @internal */
export const typesModule = ({ services, layers, register }: TypesModule): Code =>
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
        "/** @stability experimental */",
        `export type { Register } from ${target};`,
        "",
        `declare module ${target} {`,
        "  interface Register {",
        `    readonly remote: ${typeUnion("service", services)};`,
        `    readonly server: ${typeUnion("server", layers)};`,
        "  }",
        "}",
      ]),
    ),
  );
