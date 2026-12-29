import { Effect, Layer, Predicate } from "effect";

import { base, services } from "#/remotes/index.ts";

const takesTools = (): boolean =>
  Predicate.hasProperty(globalThis, "document") &&
  Predicate.hasProperty(globalThis.document, "modelContext");

/**
 * @hime5 plover.agent-tools.agent-tools
 * @internal
 */
export const agentTools: Layer.Layer<never> = Layer.effectDiscard(
  Effect.suspend(() => {
    if (!takesTools()) {
      return Effect.void;
    }
    return Effect.tryPromise({
      try: () => import("@r_masseater/plover-ui/webmcp"),
      catch: String,
    }).pipe(
      Effect.flatMap(({ exposeToAgents }) => exposeToAgents(base, services)),
      Effect.ignore({ log: "Warn" }),
    );
  }),
);
