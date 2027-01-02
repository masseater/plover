import type { PageChunk, PageServices } from "@r_masseater/plover-model/app-definition";
import { Effect, MutableRef, Predicate } from "effect";
import { Component } from "effect/ui";
import type { Html } from "effect/ui/html";

/**
 * @hime5 plover.deferred-page.type-id
 * @internal
 */
export const DeferredTypeId: unique symbol = Symbol.for("plover/DeferredPage");

/**
 * @hime5 plover.design-system.late-parts.eager-page
 * @internal
 */
export type EagerPage = Component.Component<
  string,
  unknown,
  unknown,
  unknown,
  never,
  PageServices,
  Html.Elements
>;

type Lazy<Part extends Component.Mountable.Any> = ReturnType<typeof Component.lazy<Part>>;

/** @internal */
export interface Deferred<Part extends Component.Mountable.Any> {
  readonly chunk: PageChunk;
  readonly component: Lazy<Part>;
}

const promised: <Part>(load: Effect.Effect<Part>) => Promise<Part> = Effect.runPromise;

/** @internal */
export const deferred = <Part extends Component.Mountable.Any>(
  name: string,
  load: Effect.Effect<Part>,
): Deferred<Part> => {
  const arrived = MutableRef.make(false);
  const isHere = (): boolean => MutableRef.get(arrived);
  const noted = load.pipe(Effect.tap(() => Effect.sync(() => MutableRef.set(arrived, true))));
  const component = Component.lazy<Part>(name, () => promised(noted));
  const arrive = Effect.promise(() => component.preload()).pipe(Effect.map(isHere));
  return { component, chunk: { name, arrived: isHere, arrive } };
};

/**
 * @hime5 plover.design-system.late-parts.deferred-page
 * @internal
 */
export interface DeferredPage {
  readonly [DeferredTypeId]: PageChunk;
  readonly component: Lazy<EagerPage>;
}

/** @internal */
export const deferredPage = (name: string, load: () => Promise<EagerPage>): DeferredPage => {
  const { chunk, component } = deferred(name, Effect.promise(load));
  return { [DeferredTypeId]: chunk, component };
};

/** @internal */
export const isDeferred: Predicate.Refinement<unknown, DeferredPage> = (
  page,
): page is DeferredPage => Predicate.hasProperty(page, DeferredTypeId);
