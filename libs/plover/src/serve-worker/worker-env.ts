import { MutableRef } from "effect";

/** @hime5 plover.worker-env.bindings */
type Bindings = Readonly<Record<string, unknown>>;

/** @hime5 plover.worker-env.installed */
const installed = MutableRef.make<Bindings>({});

/** @internal */
export const installWorkerEnv = (env: Bindings): void => {
  MutableRef.set(installed, env);
};

/** @internal */
export const workerEnv = (): Bindings => MutableRef.get(installed);
