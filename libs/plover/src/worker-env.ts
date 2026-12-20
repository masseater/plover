import { MutableRef } from "effect";

/**
 * @hime5 plover.worker-env.bindings
 * @internal
 */
export type WorkerBindings = Readonly<Record<string, unknown>>;

/** @hime5 plover.worker-env.installed */
const installed = MutableRef.make<WorkerBindings>({});

/** @internal */
export const installWorkerEnv = (env: WorkerBindings): void => {
  MutableRef.set(installed, env);
};

/** @internal */
export const workerEnv = (): WorkerBindings => MutableRef.get(installed);
