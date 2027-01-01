import { Array as Arr, Option, Predicate, Record as Rec, Schema, pipe } from "effect";
import type { Router } from "effect/ui";

import { argumentOf, drawnOf } from "#/argument-fields/index.ts";
import type { Written } from "#/argument-fields/index.ts";

import { listMessages } from "./list-messages.ts";
import type { ListSpec } from "./list-spec.ts";

/** @hime5 plover.query-list.sort-field */
const SORT = "sort";

/** @hime5 plover.query-list.nothing-typed */
const NOTHING_TYPED = "";

/** @hime5 plover.query-list.named */
type Named = Readonly<Record<string, unknown>>;

const fieldOf = (owner: unknown, name: string): unknown => {
  if (Predicate.hasProperty(owner, name)) {
    return owner[name];
  }
  return {};
};

const namedIn = (found: unknown): Named => {
  if (Predicate.isObject(found)) {
    return { ...found };
  }
  return {};
};

const tagOf = (route: Router.Routes["Type"]): string => String(fieldOf(route, "_tag"));

const sortableIn = (schemas: Named): readonly string[] =>
  pipe(
    Rec.get(schemas, SORT),
    Option.filter(Schema.isSchema),
    Option.flatMap(argumentOf),
    Option.map(({ choices }) => choices),
    Option.getOrElse(Arr.empty<string>),
  );

const searchSchemas = (routes: Router.Routes, route: Router.Routes["Type"]): Named => {
  const shown = fieldOf(fieldOf(routes, "routes"), tagOf(route));
  return namedIn(fieldOf(shown, "search"));
};

const typedIn = (values: Named, name: string): string =>
  pipe(
    Rec.get(values, name),
    Option.filter(Predicate.isNotNullish),
    Option.match({ onNone: () => NOTHING_TYPED, onSome: String }),
  );

/** @internal */
export const readSearch = (
  routes: Router.Routes,
  route: Router.Routes["Type"],
  filters: Readonly<Record<string, Written>>,
): Pick<ListSpec, "sort" | "sortable" | "filters" | "filtered"> => {
  const schemas = searchSchemas(routes, route);
  const values = namedIn(fieldOf(route, "search"));
  const key = tagOf(route);
  const draw = drawnOf(`QueryList of ${key}`, schemas);
  const fields = pipe(
    filters,
    Rec.map((written, name) => ({
      ...draw({ placeholder: listMessages.text("any"), ...written }, name),
      initial: typedIn(values, name),
    })),
  );
  return {
    sort: pipe(Rec.get(values, SORT), Option.filter(Predicate.isString)),
    sortable: sortableIn(schemas),
    filters: { key, fields, submit: listMessages.text("filter"), marks: {} },
    filtered: pipe(
      Rec.values(fields),
      Arr.some(({ initial }) => initial !== NOTHING_TYPED),
    ),
  };
};
