import { ownerAccess, publicAccess } from "@r_masseater/plover-model/access.ts";
import { Add, Catalog } from "@r_masseater/plover-model/doubles/index.ts";
import { Option } from "effect";
import { expect, test } from "vite-plus/test";

import { agentToolOf, formToolAttributes } from "./index.ts";

test("a public query becomes a read-only agent tool whose input schema comes from its args", () => {
  const tool = Option.getOrThrow(
    agentToolOf("/")("notes/ListNotes", Catalog, { access: publicAccess() }),
  );

  expect({ ...tool, execute: typeof tool.execute }).toStrictEqual({
    name: "notes.ListNotes",
    description: "List notes",
    inputSchema: {
      type: "object",
      properties: { shelf: { type: "string" } },
      required: ["shelf"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, consequentialHint: false },
    execute: "function",
  });
});

test("a public command is consequential, and a guarded or destructive service is not exposed", () => {
  const add = agentToolOf("/")(Add.key, Add, { access: publicAccess(), impact: "reversible" });

  expect(add.pipe(Option.map(({ annotations }) => annotations))).toStrictEqual(
    Option.some({ readOnlyHint: false, consequentialHint: true }),
  );
  expect(agentToolOf("/")(Catalog.key, Catalog, { access: ownerAccess() })).toStrictEqual(
    Option.none(),
  );
  expect(
    agentToolOf("/")(Add.key, Add, { access: publicAccess(), impact: "destructive" }),
  ).toStrictEqual(Option.none());
});

test("a form for a public command names its tool for browser agents", () => {
  const publicCommand = Option.some({ access: publicAccess() });
  const ownerCommand = Option.some({ access: ownerAccess() });

  expect(formToolAttributes(Add, publicCommand)).toStrictEqual({
    toolname: "Add",
    tooldescription: "Add",
  });
  expect(formToolAttributes(Add, ownerCommand)).toStrictEqual({});
});
