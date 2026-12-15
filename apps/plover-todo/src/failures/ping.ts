import { Access, Command } from "@masseater.dev/plover";

import { FailureMessage } from "./failure-message.ts";

/** @stability experimental */
export class Ping extends Command.Service<Ping>()({
  access: Access.owner,
  impact: "reversible",
  invalidates: () => [],
  args: {},
  success: FailureMessage,
}) {}
