import { Effect, Option, Predicate, Schema, pipe } from "effect";
import type { JsonSchema, Scope } from "effect";

import { AgentActInput, AgentQueryInput, AgentSnapshotInput } from "./agent.ts";
import type { Agent } from "./agent.ts";

/**
 * @hime5 dorvelin.operate-screen.tool
 * @stability experimental
 */
export interface AgentTool {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: JsonSchema.JsonSchema;
  readonly annotations: Readonly<{ readOnlyHint: boolean; consequentialHint: boolean }>;
  readonly run: (input: unknown) => Effect.Effect<unknown, Schema.SchemaError>;
}

const toolOf = <Input>(
  about: Readonly<{ name: string; description: string; reads: boolean }>,
  schema: Schema.Codec<Input, unknown>,
  run: (input: Input) => Effect.Effect<unknown>,
): AgentTool => ({
  name: about.name,
  description: about.description,
  inputSchema: Schema.toJsonSchemaDocument(schema, { onExcessProperty: "error" }).schema,
  annotations: { readOnlyHint: about.reads, consequentialHint: !about.reads },
  run: (input) => pipe(Schema.decodeEffect(schema)(input ?? {}), Effect.flatMap(run)),
});

/** @stability experimental */
export const agentTools = (agent: Agent): readonly AgentTool[] => [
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

/** @hime5 dorvelin.operate-screen.refused-tool */
const REFUSED = "refused";

/** @hime5 dorvelin.operate-screen.model-context */
interface ModelContext {
  readonly registerTool: (tool: unknown, options: unknown) => unknown;
}

const isModelContext = (value: unknown): value is ModelContext =>
  Predicate.hasProperty(value, "registerTool") && Predicate.isFunction(value.registerTool);

const modelContext = (): Option.Option<ModelContext> => {
  const { document } = globalThis;
  if (Predicate.hasProperty(document, "modelContext") && isModelContext(document.modelContext)) {
    return Option.some(document.modelContext);
  }
  return Option.none();
};

const registered = (
  context: ModelContext,
  tool: AgentTool,
  signal: AbortSignal,
): Effect.Effect<void> => {
  const { name, description, inputSchema, annotations, run } = tool;
  const execute = (input: unknown): Promise<unknown> => Effect.runPromise(run(input));
  return pipe(
    Effect.tryPromise({
      try: () =>
        Promise.resolve(
          context.registerTool(
            { name, description, inputSchema, annotations, execute },
            { signal },
          ),
        ),
      catch: () => REFUSED,
    }),
    Effect.ignore,
  );
};

const offeredTo = (context: ModelContext, agent: Agent): Effect.Effect<void, never, Scope.Scope> =>
  Effect.gen(function* register() {
    const controller = yield* Effect.acquireRelease(
      Effect.sync(() => new AbortController()),
      (held) =>
        Effect.sync(() => {
          held.abort();
        }),
    );
    yield* Effect.forEach(
      agentTools(agent),
      (tool) => registered(context, tool, controller.signal),
      { discard: true, concurrency: 1 },
    );
  });

/** @stability experimental */
export const registerWebMcp = (agent: Agent): Effect.Effect<void, never, Scope.Scope> =>
  Effect.suspend(() =>
    Option.match(modelContext(), {
      onNone: () => Effect.void,
      onSome: (context) => offeredTo(context, agent),
    }),
  );
