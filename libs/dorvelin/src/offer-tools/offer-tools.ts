import { Effect, Option, Predicate, pipe } from "effect";
import type { JsonSchema, Scope } from "effect";

/** @stability experimental */
export interface AgentTool<Failure> {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: JsonSchema.JsonSchema;
  readonly annotations: Readonly<{ readOnlyHint: boolean; consequentialHint: boolean }>;
  readonly run: (input: unknown) => Effect.Effect<unknown, Failure>;
}

/** @hime5 dorvelin.offer-tools.refused */
const REFUSED = "refused";

/** @hime5 dorvelin.offer-tools.called */
interface Called {
  readonly signal?: AbortSignal | undefined;
}

/** @hime5 dorvelin.offer-tools.model-context */
interface ModelContext {
  readonly registerTool: (tool: unknown, options: Readonly<{ signal: AbortSignal }>) => unknown;
}

const isModelContext: Predicate.Refinement<unknown, ModelContext> = (
  value,
): value is ModelContext =>
  Predicate.hasProperty(value, "registerTool") && Predicate.isFunction(value.registerTool);

const modelContext = (): Option.Option<ModelContext> => {
  const { document } = globalThis;
  if (Predicate.hasProperty(document, "modelContext") && isModelContext(document.modelContext)) {
    return Option.some(document.modelContext);
  }
  return Option.none();
};

const registered = <Failure>(
  context: ModelContext,
  tool: AgentTool<Failure>,
  signal: AbortSignal,
): Effect.Effect<void> => {
  const { run, ...about } = tool;
  const execute = (input: unknown, called: Called = {}): Promise<unknown> =>
    Effect.runPromise(run(input), called);
  return pipe(
    Effect.tryPromise({
      try: () => Promise.resolve(context.registerTool({ ...about, execute }, { signal })),
      catch: () => REFUSED,
    }),
    Effect.ignore,
  );
};

/** @hime5 dorvelin.offer-tools.held-controller */
const heldController = Effect.acquireRelease(
  Effect.sync(() => new AbortController()),
  (held) =>
    Effect.sync(() => {
      held.abort();
    }),
);

const offeredTo = Effect.fnUntraced(function* offeredTo<Failure>(
  context: ModelContext,
  tools: readonly AgentTool<Failure>[],
): Effect.fn.Return<void, never, Scope.Scope> {
  const { signal } = yield* heldController;
  yield* Effect.forEach(tools, (tool) => registered(context, tool, signal), {
    discard: true,
    concurrency: "unbounded",
  });
});

/** @stability experimental */
export const offerTools = <Failure>(
  tools: readonly AgentTool<Failure>[],
): Effect.Effect<void, never, Scope.Scope> =>
  Effect.suspend(() =>
    Option.match(modelContext(), {
      onNone: () => Effect.void,
      onSome: (context) => offeredTo(context, tools),
    }),
  );
