import type { ColorScheme } from "@r_masseater/plover-theme/index.ts";
import { Array as Arr, Option, Predicate, Record as Rec, Result, Schema, pipe } from "effect";
import type { Route } from "effect/ui";

import { guardOf } from "./access.ts";
import { subprocessorsOf } from "./compliance/index.ts";
import { dataClassesOf } from "./data-class.ts";
import { definedFlags } from "./flags.ts";
import type { AnyApp } from "./model/index.ts";
import { methodOf, supportedShape } from "./remote.ts";

/** @hime5 plover.app-graph.json-schema */
const JsonSchema = Schema.Record(Schema.String, Schema.Unknown);

/**
 * @hime5 plover.app-graph.route-node
 * @internal
 */
export const RouteNode = Schema.Struct({
  tag: Schema.String,
  path: Schema.String,
  params: JsonSchema,
});

/**
 * @hime5 plover.app-graph.service-node
 * @internal
 */
export const ServiceNode = Schema.Struct({
  key: Schema.String,
  method: Schema.Literals(["GET", "POST"]),
  shape: Schema.Literals(["effect", "infinite", "silent", "stream"]),
  access: Schema.String,
  impact: Schema.optionalKey(Schema.String),
  args: Schema.optionalKey(JsonSchema),
  success: Schema.optionalKey(JsonSchema),
  dataClasses: Schema.Array(Schema.String),
  invalidates: Schema.Array(Schema.String),
});

/**
 * @hime5 plover.app-graph.app-node
 * @internal
 */
export const AppNode = Schema.Struct({
  site: Schema.String,
  visibility: Schema.String,
  locales: Schema.Array(Schema.String),
  defaultLocale: Schema.String,
  colorSchemes: Schema.Array(Schema.Literals(["light", "dark"])),
  tones: Schema.Array(Schema.String),
  series: Schema.Array(Schema.String),
  routes: Schema.Array(RouteNode),
  prerendered: Schema.Array(Schema.String),
  browserDestinations: Schema.Record(Schema.String, Schema.Array(Schema.String)),
});

/** @hime5 plover.app-graph.server-destinations */
const ServerDestinations = Schema.Struct({
  server: Schema.Array(Schema.String),
  userSupplied: Schema.Boolean,
});

/** @hime5 plover.app-graph.flag-node */
const FlagNode = Schema.Struct({ key: Schema.String, expiresOn: Schema.String });

/**
 * @hime5 plover.app-graph.app-graph
 * @stability experimental
 */
export const AppGraph = Schema.Struct({
  base: Schema.String,
  apps: Schema.Array(AppNode),
  services: Schema.Array(ServiceNode),
  tables: Schema.Array(Schema.String),
  destinations: ServerDestinations,
  flags: Schema.Array(FlagNode),
});

/** @stability experimental */
export type AppGraphOf = typeof AppGraph.Type;

/** @hime5 plover.app-graph.catch-all */
const CATCH_ALL = "/*";

const jsonOf = (schema: Schema.Top): Readonly<Record<string, unknown>> => {
  const { schema: root, definitions } = Schema.toJsonSchemaDocument(schema);
  return { ...root, $defs: definitions };
};

const documentOf = (fields: Schema.Struct.Fields): Readonly<Record<string, unknown>> =>
  jsonOf(Schema.Struct(fields));

const routeNodeOf = ([tag, route]: readonly [string, Route.Any]): typeof RouteNode.Type => ({
  tag,
  path: route.path,
  params: documentOf(route.params),
});

const schemesOf = (app: AnyApp): readonly Exclude<ColorScheme, "light dark">[] =>
  pipe(
    [
      Option.as(Option.fromUndefinedOr(app.theme.light), "light" as const),
      Option.as(Option.fromUndefinedOr(app.theme.dark), "dark" as const),
    ],
    Arr.getSomes,
  );

const visibilityOf = ({ visibility }: AnyApp): string => {
  if (Predicate.isString(visibility)) {
    return visibility;
  }
  return "public";
};

const appNodeOf = (app: AnyApp): typeof AppNode.Type => ({
  site: app.site.name,
  visibility: visibilityOf(app),
  locales: app.i18n.locales,
  defaultLocale: app.i18n.defaultLocale,
  colorSchemes: schemesOf(app),
  tones: Rec.keys(app.theme.tones),
  series: Rec.keys(app.theme.series),
  routes: pipe(
    Rec.toEntries(app.routes.routes),
    Arr.filter(([, route]) => route.path !== CATCH_ALL),
    Arr.map(routeNodeOf),
  ),
  prerendered: app.prerender ?? [],
  browserDestinations: subprocessorsOf(app.csp ?? {}).browser,
});

const propertyOf = (value: unknown, name: string): Option.Option<unknown> =>
  pipe(
    Option.liftPredicate(value, (found) => Predicate.hasProperty(found, name)),
    Option.map((found) => found[name]),
  );

const schemaIn = (service: unknown, name: string): Option.Option<Schema.Top> =>
  propertyOf(service, name).pipe(Option.filter(Schema.isSchema));

const isThunk = (value: unknown): value is () => unknown => Predicate.isFunction(value);

const keyOf = (target: unknown): string => {
  if (Predicate.hasProperty(target, "key") && Predicate.isString(target.key)) {
    return target.key;
  }
  return String(target);
};

const invalidatedBy = (options: unknown): readonly string[] =>
  pipe(
    propertyOf(options, "invalidates"),
    Option.filter(isThunk),
    Option.flatMap((invalidates) => Result.getSuccess(Result.try(invalidates))),
    Option.filter((found): found is readonly unknown[] => Arr.isArray(found)),
    Option.map(Arr.map(keyOf)),
    Option.getOrElse((): readonly string[] => []),
  );

const optional = <Value>(
  name: string,
  value: Option.Option<Value>,
): Readonly<Record<string, Value>> =>
  Option.match(value, { onNone: () => ({}), onSome: (found) => ({ [name]: found }) });

const classesOf = (schemas: readonly Schema.Top[]): readonly string[] =>
  pipe(schemas, Arr.flatMap(dataClassesOf), Arr.dedupe);

const shapeIn = (service: Readonly<{ key: string }>): typeof ServiceNode.Type.shape => {
  if (Predicate.hasProperty(service, "success")) {
    return supportedShape(service);
  }
  return "effect";
};

const serviceNodeOf = (service: Readonly<{ key: string }>): typeof ServiceNode.Type => {
  const guard = guardOf(service);
  const args = schemaIn(service, "args");
  const success = schemaIn(service, "success");
  const impact = guard.pipe(
    Option.flatMap((found) => propertyOf(found, "impact")),
    Option.filter(Predicate.isString),
  );
  return {
    key: service.key,
    method: methodOf(service),
    shape: shapeIn(service),
    access: Option.match(guard, { onNone: () => "unguarded", onSome: ({ access }) => access.name }),
    ...optional("impact", impact),
    ...optional("args", args.pipe(Option.map(jsonOf))),
    ...optional("success", success.pipe(Option.map(jsonOf))),
    dataClasses: classesOf([...Option.toArray(args), ...Option.toArray(success)]),
    invalidates: Option.match(guard, { onNone: () => [], onSome: invalidatedBy }),
  };
};

const serverDestinations = (): typeof ServerDestinations.Type => {
  const { server, userSupplied } = subprocessorsOf({});
  return { server, userSupplied };
};

/** @internal */
export const appGraphOf = (
  base: string,
  apps: readonly AnyApp[],
  services: readonly Readonly<{ key: string }>[],
): AppGraphOf => ({
  base,
  apps: pipe(apps, Arr.map(appNodeOf)),
  services: pipe(services, Arr.map(serviceNodeOf)),
  tables: [],
  destinations: serverDestinations(),
  flags: definedFlags(),
});
