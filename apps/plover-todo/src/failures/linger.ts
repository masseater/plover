import { ownerAccess, commandService } from "@r_masseater/plover";
import { Schema } from "effect";

/** @stability experimental */
export class Linger extends commandService<Linger>()({
  access: ownerAccess(),
  impact: "reversible",
  limits: { timeout: "2 seconds" },
  invalidates: () => [],
  args: { millis: Schema.Finite },
  success: Schema.Finite,
}) {}
