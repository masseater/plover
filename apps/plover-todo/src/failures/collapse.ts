import { ownerAccess, commandService } from "@r_masseater/plover";

import { FailureMessage } from "./failure-message.ts";
import { Fragile } from "./fragile.ts";

/** @stability experimental */
export class Collapse extends commandService<Collapse>()({
  access: ownerAccess(),
  impact: "reversible",
  optimistic: false,
  notice: { success: "none" },
  args: {},
  success: FailureMessage,
  invalidates: () => [Fragile],
}) {}
