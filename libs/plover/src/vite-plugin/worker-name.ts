import { Effect, MutableRef } from "effect";
import type { Plugin } from "vite-plus";

import { nodeServices } from "#/node-files/index.ts";
import { serviceNameOf } from "#/write-modules/index.ts";

interface RootNamed<Settings> {
  readonly plugin: Plugin;
  readonly worker: Settings & Readonly<{ name: string }>;
}

/** @internal */
export const rootNamed = <Settings extends object>(settings: Settings): RootNamed<Settings> => {
  const name = MutableRef.make("");
  return {
    plugin: {
      name: "plover:worker-name",
      configResolved: ({ root }): Promise<void> =>
        serviceNameOf(root).pipe(
          Effect.map((found) => MutableRef.set(name, found)),
          Effect.asVoid,
          Effect.provide(nodeServices),
          Effect.runPromise,
        ),
    },
    worker: {
      ...settings,
      get name(): string {
        return MutableRef.get(name);
      },
    },
  };
};
