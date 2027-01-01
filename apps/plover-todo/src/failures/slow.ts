import { ownerAccess, queryService } from "@r_masseater/plover";
import { Schema } from "effect";

/** @stability experimental */
export class Slow extends queryService<Slow>()({
  access: ownerAccess(),
  success: Schema.Finite,
  staleTime: "1 minute",
}) {}
