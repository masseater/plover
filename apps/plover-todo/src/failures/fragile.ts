import { ownerAccess, queryService } from "@r_masseater/plover";
import { Schema } from "effect";

/** @stability experimental */
export class Fragile extends queryService<Fragile>()({
  access: ownerAccess(),
  success: Schema.String,
  staleTime: 0,
}) {}
