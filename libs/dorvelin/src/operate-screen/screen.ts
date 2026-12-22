import type { Effect } from "effect";

import type { FoundPart } from "./parts.ts";
import type { AgentPermission } from "./report.ts";

/**
 * @hime5 dorvelin.operate-screen.screen
 * @internal
 */
export interface Screen {
  readonly root: ParentNode;
  readonly parts: () => readonly FoundPart[];
  readonly allow: (permission: AgentPermission) => Effect.Effect<boolean>;
  readonly confirm: (permission: AgentPermission) => Effect.Effect<boolean>;
}
