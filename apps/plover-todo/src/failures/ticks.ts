import { Query } from "@masseater.dev/plover";
import { Schema } from "effect";

/** @stability experimental */
export class Ticks extends Query.StreamService<Ticks>()({
  success: Schema.Finite,
}) {}
