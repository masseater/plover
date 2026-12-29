import { Effect, Schema, pipe } from "effect";
import type { Scope } from "effect";

import { offerTools } from "#/offer-tools/index.ts";
import type { AgentTool } from "#/offer-tools/index.ts";

import { AgentActInput, AgentQueryInput, AgentSnapshotInput } from "./agent.ts";
import type { Agent } from "./agent.ts";

const toolOf = <Input>(
  about: Readonly<{ name: string; description: string; reads: boolean }>,
  schema: Schema.Codec<Input, unknown>,
  run: (input: Input) => Effect.Effect<unknown>,
): AgentTool<Schema.SchemaError> => ({
  name: about.name,
  description: about.description,
  inputSchema: Schema.toJsonSchemaDocument(schema, { onExcessProperty: "error" }).schema,
  annotations: { readOnlyHint: about.reads, consequentialHint: !about.reads },
  run: (input) => pipe(Schema.decodeEffect(schema)(input ?? {}), Effect.flatMap(run)),
});

/** @stability experimental */
export const agentTools = (agent: Agent): readonly AgentTool<Schema.SchemaError>[] => [
  toolOf(
    {
      name: "screen_list",
      description:
        "List the parts on the screen: ref, kind, name, value, options, errors and actions. Secret values read [redacted]. Pass from to read on past the first 100 parts.",
      reads: true,
    },
    AgentSnapshotInput,
    agent.snapshot,
  ),
  toolOf(
    {
      name: "screen_search",
      description:
        "Find parts that are on the screen now by the words of their name or options, or search the options of one part. Give part (a ref or a name, or place > name) with text and from to page through its options. It opens nothing: open a tab, menu or dialog with screen_act to look inside.",
      reads: true,
    },
    AgentQueryInput,
    agent.query,
  ),
  toolOf(
    {
      name: "screen_act",
      description:
        "Operate parts in order, stopping at the first step that fails. Each step names a part by ref, name or place > name, an action (the first of the part when left out) and its value. Give expect to check the value afterwards, or alone to only check it. Parts behind closed tabs, menus and dialogs are opened by name. A step that ends unchanged still shows the old value: the app refused it or is still working, so look again before you repeat it.",
      reads: false,
    },
    AgentActInput,
    agent.act,
  ),
];

/** @stability experimental */
export const registerWebMcp = (agent: Agent): Effect.Effect<void, never, Scope.Scope> =>
  offerTools(agentTools(agent));
