import { ownerAccess, commandService } from "@r_masseater/plover";

import { FailureMessage } from "./failure-message.ts";

/** @stability experimental */
export class Explode extends commandService<Explode>()({
  access: ownerAccess(),
  impact: "reversible",
  optimistic: false,
  notice: { success: "none" },
  invalidates: () => [],
  args: {},
  success: FailureMessage,
}) {}
