import { Access, Command } from "@masseater.dev/plover";

import { FailureMessage } from "./failure-message.ts";

/** @stability experimental */
export class Explode extends Command.Service<Explode>()({
  access: Access.owner,
  impact: "reversible",
  invalidates: () => [],
  args: {},
  success: FailureMessage,
}) {}
