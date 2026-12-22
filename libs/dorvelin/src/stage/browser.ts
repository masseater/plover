import axe from "axe-core";
import {
  Array as Arr,
  Effect,
  MutableRef,
  Predicate,
  Record as Rec,
  Scope,
  Stream,
  pipe,
} from "effect";

import { makeAgent, registerWebMcp } from "#/operate-screen/index.ts";
import type { AgentTool } from "#/operate-screen/index.ts";

import { SCENES } from "./gallery.ts";

/** @hime5 dorvelin.stage.answers */
const ANSWERS = MutableRef.make(false);

/** @hime5 dorvelin.stage.heard */
const HEARD = MutableRef.make<readonly string[]>([]);

/** @hime5 dorvelin.stage.offered-tool */
type Offered = Omit<AgentTool, "run"> & {
  readonly execute: (input: unknown) => Promise<unknown>;
};

/** @hime5 dorvelin.stage.offered */
const OFFERED = MutableRef.make<readonly Offered[]>([]);

/** @hime5 dorvelin.stage.life */
const LIFE = Scope.makeUnsafe();

/** @hime5 dorvelin.stage.browser-agent */
const agent = makeAgent({
  allow: ({ action }) => Effect.succeed(action !== "month"),
  confirm: () => Effect.sync(() => MutableRef.get(ANSWERS)),
});

/** @hime5 dorvelin.stage.listening */
const listening = pipe(
  agent.changes,
  Stream.runForEach(({ by, kind, event }) =>
    Effect.sync(() => {
      MutableRef.update(HEARD, Arr.append(`${by} ${kind} ${event}`));
    }),
  ),
);

/** @hime5 dorvelin.stage.offer */
const OFFER = {
  registerTool: (tool: Offered): void => {
    MutableRef.update(OFFERED, Arr.append(tool));
  },
};

/** @internal */
export const sceneNames = (): readonly string[] => Rec.keys(SCENES);

/** @internal */
export const open = (name: keyof typeof SCENES): Promise<void> => {
  Object.defineProperty(document, "modelContext", { value: OFFER, configurable: true });
  const container = document.createElement("main");
  document.body.append(container);
  const listened = Effect.forkScoped(listening);
  const shown = pipe(
    SCENES[name](container),
    Effect.andThen(listened),
    Effect.andThen(registerWebMcp(agent)),
    Scope.provide(LIFE),
  );
  return Effect.runPromise(shown);
};

/** @internal */
export const answers = (confirmed: boolean): void => {
  MutableRef.set(ANSWERS, confirmed);
};

/** @internal */
export const heard = (): readonly string[] => MutableRef.get(HEARD);

/** @internal */
export const tools = (): readonly string[] =>
  pipe(
    MutableRef.get(OFFERED),
    Arr.map(({ name, annotations }) => `${name} ${String(annotations.readOnlyHint)}`),
  );

/** @internal */
export const call = (name: string, input: unknown): Promise<unknown> =>
  pipe(
    MutableRef.get(OFFERED),
    Arr.filter((tool) => tool.name === name),
    Arr.map((tool) => tool.execute(input)),
    Arr.filter(Predicate.isNotUndefined),
    (called) => Promise.all(called),
  );

/** @hime5 dorvelin.stage.axe-rules */
const RULES = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** @internal */
export const violations = (): Promise<readonly string[]> => {
  const checked = pipe(
    Effect.promise(() => axe.run(document, { runOnly: RULES })),
    Effect.map((found) =>
      pipe(
        found.violations,
        Arr.flatMap(({ id, nodes }) =>
          pipe(
            nodes,
            Arr.map(({ html }) => `${id} ${html}`),
          ),
        ),
      ),
    ),
  );
  return Effect.runPromise(checked);
};
