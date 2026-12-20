import { Access, Command } from "@r_masseater/plover";

import { FailureMessage } from "./failure-message.ts";

/** @stability experimental */
export class Explode extends Command.Service<Explode>()({
  access: Access.owner,
  impact: "reversible",
  invalidates: () => [],
  args: {},
  success: FailureMessage,
}) {}
