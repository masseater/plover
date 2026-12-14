import { Query } from "@masseater.dev/plover";
import { Schema } from "effect";

/** @stability experimental */
export class Fragile extends Query.Service<Fragile>()({
  success: Schema.String,
  staleTime: 0,
}) {}
