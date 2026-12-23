import type { drizzleD1Layer } from "@r_masseater/tarnivel";
import type { AnyRelations, EmptyRelations } from "drizzle-orm";
import type { Context } from "effect";

export type D1Drizzle<Relations extends AnyRelations = EmptyRelations> = Context.Service.Shape<
  Parameters<typeof drizzleD1Layer<never, Relations>>[0]
>;

export type Batched = Parameters<D1Drizzle["atomically"]>[0][number];
