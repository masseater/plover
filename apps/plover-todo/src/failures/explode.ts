import { Command } from "@masseater.dev/plover";

import { FailureMessage } from "./failure-message.ts";

/** @stability experimental */
export class Explode extends Command.Service<Explode>()({
  args: {},
  success: FailureMessage,
}) {}
