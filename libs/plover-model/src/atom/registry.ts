import { Context, Effect, Layer, Scope } from "effect";
import { Atom, AtomRegistry, Reactivity } from "effect/reactivity";

declare module "effect/ui/Command" {
  interface FrameworkServices {
    readonly AtomRegistry: AtomRegistry.AtomRegistry;
    readonly Reactivity: Reactivity.Reactivity;
  }
}

/**
 * @hime5 plover.registry.reactive-services
 * @stability experimental
 */
export type ReactiveServices = AtomRegistry.AtomRegistry | Reactivity.Reactivity;

/** @hime5 plover.registry.shared-reactivity */
const sharedReactivity = Layer.effect(Reactivity.Reactivity)(
  Effect.gen(function* share() {
    const registry = yield* AtomRegistry.AtomRegistry;
    const scope = yield* Scope.Scope;
    const memoMap = registry.get(Atom.runtime.memoMap);
    const built = yield* Layer.buildWithMemoMap(Reactivity.layer, memoMap, scope);
    return Context.get(built, Reactivity.Reactivity);
  }),
);

/**
 * @hime5 plover.registry.registry-layer
 * @internal
 */
export const registryLayer = Layer.provideMerge(sharedReactivity, AtomRegistry.layer);
