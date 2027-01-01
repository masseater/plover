import { href, hrefOf } from "@r_masseater/plover";
import type { ButtonLink, DomLink, Link, WavyLink } from "@r_masseater/plover/ui";
import { expect, expectTypeOf, test } from "vite-plus/test";

import { TodoRoute } from "./routes.ts";

type LinkOptions = Parameters<typeof Link>[1];

type WavyOptions = Parameters<typeof WavyLink>[1];

type DomOptions = Parameters<typeof DomLink>[0];

type AppHref = Parameters<typeof href>[0];

test("the links of an app take its own routes, and another address only as an external one", () => {
  expectTypeOf<{ href: "/about" }>().toExtend<LinkOptions>();
  expectTypeOf<{ href: "#main" }>().toExtend<LinkOptions>();
  expectTypeOf<{ href: "/abuot" }>().not.toExtend<LinkOptions>();
  expectTypeOf<{ href: "https://example.com" }>().not.toExtend<LinkOptions>();
  expectTypeOf<{ href: "https://example.com"; external: true }>().toExtend<LinkOptions>();
  expectTypeOf<{ href: "/abuot" }>().not.toExtend<Parameters<typeof ButtonLink>[1]>();
  expectTypeOf<{ href: "/abuot"; text: "About" }>().not.toExtend<WavyOptions>();
  expectTypeOf<{ href: "/about"; text: "About" }>().toExtend<WavyOptions>();
  expectTypeOf<{ href: "blob:1"; download: "take.webm" }>().toExtend<DomOptions>();
  expectTypeOf<{ href: "blob:1" }>().not.toExtend<DomOptions>();
});

test("a path made outside a link is checked against the same routes", () => {
  expectTypeOf<"/about">().toExtend<AppHref>();
  expectTypeOf<"/abuot">().not.toExtend<AppHref>();

  expect(href("/about")).toBe("/about");
  expect(hrefOf(TodoRoute, TodoRoute.About())).toBe("/about");
});
