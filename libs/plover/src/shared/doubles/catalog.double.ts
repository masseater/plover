import { Query } from "@effect/ui";
import { Effect, Schema } from "effect";

/** @stability experimental */
export class Catalog extends Query.Service<Catalog>()("plover/doubles/Catalog", {
  args: { shelf: Schema.String },
  success: Schema.Array(Schema.String),
  staleTime: "1 minute",
}) {}

/** @stability experimental */
export const CatalogLive = Catalog.toLayer(
  Effect.succeed(({ shelf }: Readonly<{ shelf: string }>) =>
    Effect.succeed([`${shelf}-1`, `${shelf}-2`]),
  ),
);
