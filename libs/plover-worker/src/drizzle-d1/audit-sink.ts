import { AuditSink } from "@r_masseater/plover-model/compliance/index.ts";
import type { AuditEntry } from "@r_masseater/plover-model/compliance/index.ts";
import type { AnyRelations } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";

import type { D1Drizzle } from "./connection.ts";
import { ploverAuditLog } from "./plover.table.ts";

/** @hime5 plover.drizzle-d1.args-text */
const ArgsText = Schema.Unknown.pipe(Schema.fromJsonString);

const d1AuditSink =
  (drizzle: D1Drizzle<AnyRelations>) =>
  (entry: AuditEntry): Effect.Effect<void> =>
    Schema.encodeEffect(ArgsText)(entry.args).pipe(
      Effect.flatMap((args) => drizzle.db.insert(ploverAuditLog).values({ ...entry, args })),
      Effect.asVoid,
      Effect.orDie,
    );

/** @internal */
export const auditSinkLayer = <Relations extends AnyRelations, Needs>(
  connection: Effect.Effect<D1Drizzle<Relations>, never, Needs>,
): Layer.Layer<never, never, Needs> =>
  connection.pipe(
    Effect.map((drizzle) => d1AuditSink(drizzle)),
    Layer.effect(AuditSink),
  );
