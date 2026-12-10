import { Effect, Schema } from "effect";
import { Query } from "effect/ui";

/** @stability experimental */
export class Catalog extends Query.Service<Catalog>()("Catalog", {
  args: { shelf: Schema.String },
  success: Schema.Array(Schema.String),
  staleTime: "1 minute",
}) {}

/**
 * @hime5 plover.catalog.double.catalog-live
 * @stability experimental
 */
export const CatalogLive = Catalog.toLayer(
  Effect.succeed(({ shelf }: Readonly<{ shelf: string }>) =>
    Effect.succeed([`${shelf}-1`, `${shelf}-2`]),
  ),
);
