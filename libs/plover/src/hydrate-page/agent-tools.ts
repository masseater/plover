import { Effect, Layer } from "effect";

import { base, services } from "#/remotes/index.ts";
import { exposeToAgents } from "#/webmcp/index.ts";

/**
 * @hime5 plover.agent-tools.agent-tools
 * @internal
 */
export const agentTools: Layer.Layer<never> = Layer.effectDiscard(
  Effect.suspend(() => exposeToAgents(base, services)),
);
