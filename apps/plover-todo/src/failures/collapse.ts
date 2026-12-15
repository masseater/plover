import { Access, Command } from "@masseater.dev/plover";

import { FailureMessage } from "./failure-message.ts";
import { Fragile } from "./fragile.ts";

/** @stability experimental */
export class Collapse extends Command.Service<Collapse>()({
  access: Access.owner,
  impact: "reversible",
  args: {},
  success: FailureMessage,
  invalidates: () => [Fragile],
}) {}
