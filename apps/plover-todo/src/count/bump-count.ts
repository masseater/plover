import { Effect } from "effect";
import { Command, Component } from "effect/ui";

import { bump } from "./count.ts";

/**
 * @hime5 plover-todo.bump-count.bump-count
 * @stability experimental
 */
export const BumpCount = Command.make("count/BumpCount", {}, () =>
  bump.pipe(Effect.as(Component.noop)),
);
