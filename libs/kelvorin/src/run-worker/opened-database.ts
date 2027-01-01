import { D1, DurableObjectNamespace } from "@alchemy.run/cloudflare-runtime/core/bindings";
import { open } from "@alchemy.run/cloudflare-runtime/core/platform-proxy/PlatformProxy";
import type {
  D1Database,
  D1DatabaseSession,
  D1ExecResult,
  D1PreparedStatement,
  D1Result,
} from "@cloudflare/workers-types";
import { tailRuntimeEnv } from "@r_masseater/workers-otel/vitest-otlp/workers";
import { Array as Arr, Effect, Predicate, Schema, pipe } from "effect";

/** @hime5 kelvorin.opened-database.batch-class */
const BATCH_CLASS = "Batch";

/** @hime5 kelvorin.opened-database.batch-module */
const BATCH_MODULE = `import { DurableObject } from "cloudflare:workers";
export class ${BATCH_CLASS} extends DurableObject {
  batch(statements) {
    return this.env.DB.batch(
      statements.map(({ sql, values }) => this.env.DB.prepare(sql).bind(...values)),
    );
  }
}`;

/** @hime5 kelvorin.opened-database.chain */
const CHAIN = Symbol.for("cloudflare-runtime/platform-proxy/chain");

/** @hime5 kelvorin.opened-database.call */
const Call = Schema.Struct({ method: Schema.String, args: Schema.Array(Schema.Unknown) });

/** @hime5 kelvorin.opened-database.sent */
const Sent = Schema.Struct({ [CHAIN]: Schema.Struct({ chain: Schema.Array(Call) }) });

/** @hime5 kelvorin.opened-database.statement */
type Statement = Readonly<{ sql: unknown; values: readonly unknown[] }>;

/** @hime5 kelvorin.opened-database.batches */
type Batches = Readonly<{
  idFromName: (name: string) => unknown;
  get: (id: unknown) => Readonly<{
    batch: (statements: readonly Statement[]) => Promise<D1Result[]>;
  }>;
}>;

/** @hime5 kelvorin.opened-database.env */
type Env = Readonly<{ DB: D1Database; BATCH: Batches }>;

/** @hime5 kelvorin.opened-database.batched */
const BATCHED = "batch";

/** @hime5 kelvorin.opened-database.database */
const Database = Schema.declare((input: unknown): input is D1Database =>
  Predicate.hasProperty(input, BATCHED),
);

const decodeDatabase = Schema.decodeUnknownEffect(Database);

const decodeSent = Schema.decodeUnknownEffect(Sent);

const statementOf = (prepared: D1PreparedStatement): Effect.Effect<Statement, Schema.SchemaError> =>
  decodeSent(prepared).pipe(
    Effect.map(({ [CHAIN]: { chain } }) => {
      const argumentsOf = (method: string): readonly unknown[] =>
        pipe(
          chain,
          Arr.filter((call) => call.method === method),
          Arr.flatMap(({ args }) => args),
        );
      const [sql] = argumentsOf("prepare");
      return { sql, values: argumentsOf("bind") };
    }),
  );

const batching = ({ DB, BATCH }: Env): Effect.Effect<D1Database> => {
  const batch = (statements: readonly D1PreparedStatement[]): Promise<D1Result[]> =>
    Effect.forEach(statements, statementOf, { concurrency: 1 }).pipe(
      Effect.flatMap((sent) =>
        Effect.promise(() => BATCH.get(BATCH.idFromName(BATCHED)).batch(sent)),
      ),
      Effect.runPromise,
    );
  const database = {
    batch,
    prepare: (sql: string): D1PreparedStatement => DB.prepare(sql),
    exec: (sql: string): Promise<D1ExecResult> => DB.exec(sql),
    withSession: (from?: string): D1DatabaseSession => DB.withSession(from),
  };
  return decodeDatabase(database).pipe(Effect.orDie);
};

/** @stability experimental */
export const openedDatabase = Effect.fn(function* openedDatabase(id: string) {
  const bindings = [
    D1.local({ binding: "DB", id }),
    DurableObjectNamespace.local({ binding: "BATCH", className: BATCH_CLASS }),
  ];
  const { env } = yield* open<typeof bindings, Env>({
    name: `opened-database-${id}`,
    bindings,
    modules: [{ name: "batch.mjs", type: "ESModule", content: BATCH_MODULE }],
    durableObjectNamespaces: [{ className: BATCH_CLASS, sql: true }],
    workerd: { env: tailRuntimeEnv() },
  });
  return yield* batching(env);
});
