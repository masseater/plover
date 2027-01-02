import type { D1Database, KVNamespace, R2Bucket } from "@cloudflare/workers-types";
import { Array as Arr, Effect, Option, Predicate, Record as Rec, pipe } from "effect";

/** @hime5 plover.readiness-probes.probe-key */
const PROBE_KEY = "plover:ready";

/** @hime5 plover.readiness-probes.timeout */
const TIMEOUT = "2 seconds";

/** @hime5 plover.readiness-probes.unreachable */
const UNREACHABLE = "unreachable";

const hasMethods =
  (methods: readonly string[]) =>
  (binding: unknown): boolean =>
    pipe(
      methods,
      Arr.every(
        (method) => Predicate.hasProperty(binding, method) && Predicate.isFunction(binding[method]),
      ),
    );

const isService = hasMethods(["fetch"]);

const isD1: Predicate.Refinement<unknown, D1Database> = (binding): binding is D1Database =>
  hasMethods(["prepare", "batch", "exec"])(binding);

const isKv: Predicate.Refinement<unknown, KVNamespace> = (binding): binding is KVNamespace =>
  hasMethods(["get", "put", "list", "getWithMetadata"])(binding);

const isR2: Predicate.Refinement<unknown, R2Bucket> = (binding): binding is R2Bucket =>
  hasMethods(["head", "put", "list", "createMultipartUpload"])(binding);

/** @internal */
export const probeOf = (binding: unknown): Option.Option<() => Promise<unknown>> => {
  if (isService(binding)) {
    return Option.none();
  }
  if (isD1(binding)) {
    return Option.some(() => binding.prepare("SELECT 1").first());
  }
  if (isKv(binding)) {
    return Option.some(() => binding.get(PROBE_KEY));
  }
  if (isR2(binding)) {
    return Option.some(() => binding.head(PROBE_KEY));
  }
  return Option.none();
};

const answered = (probe: () => Promise<unknown>): Effect.Effect<boolean> =>
  Effect.tryPromise({ try: probe, catch: () => UNREACHABLE }).pipe(
    Effect.timeout(TIMEOUT),
    Effect.as(true),
    Effect.orElseSucceed(() => false),
  );

/** @internal */
export const readinessOf = (
  bindings: Readonly<Record<string, unknown>>,
): Effect.Effect<Readonly<Record<string, boolean>>> =>
  pipe(
    Rec.toEntries(bindings),
    Arr.flatMap(([name, binding]) =>
      pipe(
        probeOf(binding),
        Option.map((probe) => answered(probe).pipe(Effect.map((ok) => [name, ok] as const))),
        Option.toArray,
      ),
    ),
    (probes) => Effect.all(probes, { concurrency: "unbounded" }),
    Effect.map(Rec.fromEntries),
  );
