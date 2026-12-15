import { Access, Query } from "@masseater.dev/plover";
import { Schema } from "effect";

/** @stability experimental */
export class Fragile extends Query.Service<Fragile>()({
  access: Access.owner,
  success: Schema.String,
  staleTime: 0,
}) {}
