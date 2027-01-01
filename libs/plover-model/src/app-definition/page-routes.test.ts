import { Schema } from "effect";
import { Route } from "effect/ui";
import { expectTypeOf, test } from "vite-plus/test";

import type { RouteHref, RoutePath } from "./page-routes.ts";
import type { AppHref } from "./register.ts";

/** @hime5 plover.page-routes.test.routes */
const routes = Route.union({
  Home: Route.make("/"),
  Projects: Route.make("/projects", { search: { tag: Schema.String } }),
  Video: Route.make("/videos/:id", { params: { id: Schema.Int } }),
  Post: Route.make("/:category/:slug", {
    params: { category: Schema.Literals(["blogs", "notes"]), slug: Schema.String },
  }),
  Lost: Route.make("/*"),
});

type Path = RoutePath<typeof routes>;

type Href = RouteHref<typeof routes>;

test("a path of the app is one of its routes, with each parameter in the form its schema takes", () => {
  expectTypeOf<Path>().toEqualTypeOf<
    "/" | "/projects" | `/videos/${number}` | `/blogs/${string}` | `/notes/${string}`
  >();
  expectTypeOf<"/videos/3">().toExtend<Path>();
  expectTypeOf<"/videos/first">().not.toExtend<Path>();
  expectTypeOf<"/films/first">().not.toExtend<Path>();
  expectTypeOf<"/project">().not.toExtend<Path>();
  expectTypeOf<"/projects?tag=a">().not.toExtend<Path>();
  expectTypeOf<"/#top">().not.toExtend<Path>();
});

test("a link may also name a place in the page, and a query where the route reads one", () => {
  expectTypeOf<Path>().toExtend<Href>();
  expectTypeOf<"/#top">().toExtend<Href>();
  expectTypeOf<"/projects?tag=a">().toExtend<Href>();
  expectTypeOf<"/projects?tag=a#top">().toExtend<Href>();
  expectTypeOf<"/videos/3?at=1">().not.toExtend<Href>();
  expectTypeOf<"/?tag=a">().not.toExtend<Href>();
  expectTypeOf<"/project">().not.toExtend<Href>();
});

test("without registered routes, as in a library, a link takes any text", () => {
  expectTypeOf<AppHref>().toEqualTypeOf<string>();
});
