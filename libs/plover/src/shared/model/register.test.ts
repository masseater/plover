import { expect, expectTypeOf, test } from "vite-plus/test";

import { Greeting } from "#/shared/doubles/index.ts";
import type {
  Add,
  Catalog,
  Drip,
  Feed,
  Fire,
  Greeter,
  Live,
  Probe,
  Watch,
  implementations,
} from "#/shared/doubles/index.ts";

import type { Needs, Remote, ServerLayer, ServerOut } from "./register.ts";

type Registered = Probe | Live | Add | Watch | Fire | Greeting | Catalog | Feed | Drip;

test("registered services are what the browser calls, and the Worker only provides what its server layers need", () => {
  expectTypeOf<Remote>().toEqualTypeOf<Registered>();
  expectTypeOf<ServerLayer>().toEqualTypeOf<typeof implementations>();
  expectTypeOf<ServerOut>().toEqualTypeOf<Registered>();
  expectTypeOf<Needs>().toEqualTypeOf<Greeter>();
  expect(Greeting.key).toBe("plover/doubles/Greeting");
});
