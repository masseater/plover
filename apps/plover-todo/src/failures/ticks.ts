import { ownerAccess, streamQueryService } from "@r_masseater/plover";
import { Schema } from "effect";

/** @stability experimental */
export class Ticks extends streamQueryService<Ticks>()({
  access: ownerAccess(),
  success: Schema.Finite,
}) {}
