import { Command, Component } from "@effect/ui";
import { Effect } from "effect";

import { bump } from "./count.ts";

/** @stability experimental */
export const BumpCount = Command.make("count/BumpCount", {}, () =>
  bump.pipe(Effect.as(Component.noop)),
);
