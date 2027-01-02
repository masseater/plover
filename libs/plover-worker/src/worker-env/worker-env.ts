import type { D1Client } from "@effect/sql-d1";
import { Effect, flow, MutableRef, Schema } from "effect";

/**
 * @hime5 plover.worker-env.bindings
 * @internal
 */
export type WorkerBindings = Readonly<Record<string, unknown>>;

/** @hime5 plover.worker-env.installed */
const installed = MutableRef.make<WorkerBindings>({});

/** @internal */
export const installWorkerEnv = flow(
  (env: WorkerBindings): Effect.Effect<WorkerBindings> =>
    Effect.sync(() => {
      MutableRef.set(installed, env);
      return env;
    }),
  Effect.runSync,
);

/** @internal */
export const workerEnv = (): WorkerBindings => MutableRef.get(installed);

/** @internal */
export type D1 = D1Client.D1ClientConfig["db"];

/**
 * @hime5 plover.worker-env.d1-binding
 * @internal
 */
export const D1Binding = Schema.declare(
  (input: unknown): input is D1 =>
    typeof input === "object" && input !== null && "prepare" in input && "batch" in input,
);
