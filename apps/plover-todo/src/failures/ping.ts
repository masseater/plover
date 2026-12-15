import { Command } from "@masseater.dev/plover";

import { FailureMessage } from "./failure-message.ts";

/** @stability experimental */
export class Ping extends Command.Service<Ping>()({
  impact: "reversible",
  args: {},
  success: FailureMessage,
}) {}
