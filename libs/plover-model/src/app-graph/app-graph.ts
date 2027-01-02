import { MODES } from "@r_masseater/plover-theme/define-theme";
import type { Mode } from "@r_masseater/plover-theme/define-theme";
import { Array as Arr, Option, Predicate, Record as Rec, Result, Schema, pipe } from "effect";
import type { JsonSchema as Json } from "effect";
import type { Route } from "effect/ui";

import { guardOf } from "#/access/index.ts";
import type { App } from "#/app-definition/index.ts";
import { subprocessorsOf } from "#/compliance/index.ts";
import { dataClassesOf } from "#/data-class/index.ts";
import { definedFlags } from "#/flags/index.ts";
import type { Path } from "#/framework-paths/index.ts";
import { SERVICE_METHOD, SERVICE_SHAPE, methodOf, supportedShape } from "#/remote-service/index.ts";

/** @hime5 plover.app-graph.json-schema */
const JsonSchema = Schema.Record(Schema.String, Schema.Unknown);

/**
 * @hime5 plover.app-graph.notice-kind
 * @internal
 */
export const NOTICE_KIND = { told: "told", silent: "silent" } as const;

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
  method: Schema.Enum(SERVICE_METHOD),
  shape: Schema.Enum(SERVICE_SHAPE),
  access: Schema.String,
  impact: Schema.optionalKey(Schema.String),
  notice: Schema.optionalKey(Schema.Enum(NOTICE_KIND)),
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
  colorSchemes: Schema.Array(Schema.Literals(MODES)),
  tones: Schema.Array(Schema.String),
  series: Schema.Array(Schema.String),
  routes: Schema.Array(RouteNode),
  login: Schema.optionalKey(Schema.String),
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
  base: Schema.TemplateLiteral(["/", Schema.String]),
  apps: Schema.Array(AppNode),
  services: Schema.Array(ServiceNode),
  tables: Schema.Array(Schema.String),
  destinations: ServerDestinations,
  flags: Schema.Array(FlagNode),
  optOut: Schema.Record(Schema.String, Schema.String),
});

/** @stability experimental */
export type AppGraphOf = typeof AppGraph.Type;

/** @hime5 plover.app-graph.catch-all */
const CATCH_ALL = "/*";

/** @hime5 plover-model.app-graph.app-graph.json-of */
type JsonOf = Json.JsonSchema & Readonly<{ $defs: Json.Definitions }>;

const jsonOf = (schema: Schema.Top): JsonOf => {
  const { schema: root, definitions } = Schema.toJsonSchemaDocument(schema);
  return { ...root, $defs: definitions };
};

const documentOf = (fields: Schema.Struct.Fields): JsonOf => jsonOf(Schema.Struct(fields));

const routeNodeOf = ([tag, route]: readonly [string, Route.Any]): typeof RouteNode.Type => ({
  tag,
  path: route.path,
  params: documentOf(route.params),
});

const schemesOf = (app: App): readonly Mode[] =>
  pipe(
    MODES,
    Arr.filter((mode) => Predicate.isNotUndefined(app.theme[mode])),
  );

const visibilityOf = ({ visibility }: App): string => {
  if (Predicate.isString(visibility)) {
    return visibility;
  }
  return "public";
};

const appNodeOf = (app: App): typeof AppNode.Type => ({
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
  ...Option.match(Option.fromUndefinedOr(app.login), {
    onNone: () => ({}),
    onSome: ({ path }) => ({ login: path }),
  }),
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

/** @hime5 plover-model.app-graph.app-graph.args-reader */
type ArgsReader = (args: unknown) => unknown;

const isArgsReader: Predicate.Refinement<unknown, ArgsReader> = (value): value is ArgsReader =>
  Predicate.isFunction(value);

/** @hime5 plover.app-graph.args-dependent */
const ARGS_DEPENDENT = ["(depends on the arguments)"];

const keyOf = (target: unknown): string => {
  if (Predicate.hasProperty(target, "query")) {
    return keyOf(target.query);
  }
  if (Predicate.hasProperty(target, "key") && Predicate.isString(target.key)) {
    return target.key;
  }
  return String(target);
};

const invalidatedBy = (options: unknown): readonly string[] =>
  pipe(
    propertyOf(options, "invalidates"),
    Option.filter(isArgsReader),
    Option.map((invalidates) =>
      pipe(
        Result.try(() => invalidates({})),
        Result.getSuccess,
        Option.filter((found): found is readonly unknown[] => Arr.isArray(found)),
        Option.match({ onNone: () => ARGS_DEPENDENT, onSome: Arr.map(keyOf) }),
      ),
    ),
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
  return SERVICE_SHAPE.effect;
};

const noticeIn = (options: unknown): Option.Option<keyof typeof NOTICE_KIND> =>
  pipe(
    propertyOf(options, "notice"),
    Option.flatMap((notice) => propertyOf(notice, "success")),
    Option.map((success) => {
      if (success === "none") {
        return NOTICE_KIND.silent;
      }
      return NOTICE_KIND.told;
    }),
  );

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
    ...optional("notice", guard.pipe(Option.flatMap(noticeIn))),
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
  base: Path,
  apps: readonly App[],
  services: readonly Readonly<{ key: string }>[],
): AppGraphOf => ({
  base,
  apps: pipe(apps, Arr.map(appNodeOf)),
  services: pipe(services, Arr.map(serviceNodeOf)),
  tables: [],
  optOut: {},
  destinations: serverDestinations(),
  flags: definedFlags(),
});
