import { exposeToAgents } from "@r_masseater/plover-ui/webmcp/index.ts";
import { Effect, Layer } from "effect";

import { base, services } from "#/remotes/index.ts";

/**
 * @hime5 plover.agent-tools.agent-tools
 * @internal
 */
export const agentTools: Layer.Layer<never> = Layer.effectDiscard(
  Effect.suspend(() => exposeToAgents(base, services)),
);
