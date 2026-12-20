import { Access, Query } from "@r_masseater/plover";
import { Schema } from "effect";

/** @stability experimental */
export class Fragile extends Query.Service<Fragile>()({
  access: Access.owner,
  success: Schema.String,
  staleTime: 0,
}) {}
