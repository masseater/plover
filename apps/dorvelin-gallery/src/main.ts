import { makeAgent, registerWebMcp } from "@r_masseater/dorvelin/agent";
import type { AgentTool } from "@r_masseater/dorvelin/agent";
import axe from "axe-core";
import {
  Array as Arr,
  Effect,
  MutableRef,
  Option,
  Predicate,
  Record as Rec,
  Scope,
  Stream,
  pipe,
} from "effect";

import { SCENES } from "#/scenes.ts";

/** @hime5 dorvelin-gallery.answers */
const ANSWERS = MutableRef.make(false);

/** @hime5 dorvelin-gallery.heard */
const HEARD = MutableRef.make<readonly string[]>([]);

/** @hime5 dorvelin-gallery.offered-tool */
type Offered = Omit<AgentTool, "run"> & {
  readonly execute: (input: unknown) => Promise<unknown>;
};

/** @hime5 dorvelin-gallery.offered */
const OFFERED = MutableRef.make<readonly Offered[]>([]);

/** @hime5 dorvelin-gallery.life */
const LIFE = Scope.makeUnsafe();

/** @hime5 dorvelin-gallery.browser-agent */
const agent = makeAgent({
  allow: ({ action }) => Effect.succeed(action !== "month"),
  confirm: () => Effect.sync(() => MutableRef.get(ANSWERS)),
});

/** @hime5 dorvelin-gallery.listening */
const listening = pipe(
  agent.changes,
  Stream.runForEach(({ by, kind, event }) =>
    Effect.sync(() => {
      MutableRef.update(HEARD, Arr.append(`${by} ${kind} ${event}`));
    }),
  ),
);

/** @hime5 dorvelin-gallery.offer */
const OFFER = {
  registerTool: (tool: Offered): void => {
    MutableRef.update(OFFERED, Arr.append(tool));
  },
};

/** @hime5 dorvelin-gallery.scene-name */
type SceneName = keyof typeof SCENES;

const opened = (name: SceneName): Effect.Effect<void> => {
  Object.defineProperty(document, "modelContext", { value: OFFER, configurable: true });
  const container = document.createElement("main");
  document.body.append(container);
  const listened = Effect.forkScoped(listening);
  return pipe(
    SCENES[name](container),
    Effect.andThen(listened),
    Effect.andThen(registerWebMcp(agent)),
    Scope.provide(LIFE),
    Effect.andThen(
      Effect.sync(() => {
        document.documentElement.dataset["scene"] = name;
      }),
    ),
  );
};

const answers = (confirmed: boolean): void => {
  MutableRef.set(ANSWERS, confirmed);
};

const heard = (): readonly string[] => MutableRef.get(HEARD);

const tools = (): readonly string[] =>
  pipe(
    MutableRef.get(OFFERED),
    Arr.map(({ name, annotations }) => `${name} ${String(annotations.readOnlyHint)}`),
  );

const call = (name: string, input: unknown): Promise<unknown> =>
  pipe(
    MutableRef.get(OFFERED),
    Arr.filter((tool) => tool.name === name),
    Arr.map((tool) => tool.execute(input)),
    Arr.filter(Predicate.isNotUndefined),
    (called) => Promise.all(called),
  );

/** @hime5 dorvelin-gallery.axe-rules */
const RULES = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const violations = (): Promise<readonly string[]> => {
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

const drawIndex = (): void => {
  const links = pipe(
    Rec.keys(SCENES),
    Arr.map((name) => {
      const link = document.createElement("a");
      link.href = `?scene=${name}`;
      link.textContent = name;
      const item = document.createElement("li");
      item.append(link);
      return item;
    }),
  );
  const list = document.createElement("ul");
  list.append(...links);
  document.body.append(list);
};

const isScene = (name: string): name is SceneName =>
  pipe(
    Rec.keys(SCENES),
    Arr.some((known) => known === name),
  );

Object.assign(globalThis, { stage: { answers, call, heard, tools, violations } });

/** @hime5 dorvelin-gallery.asked-scene */
const askedScene = pipe(
  Option.fromNullOr(new URL(location.href).searchParams.get("scene")),
  Option.filter(isScene),
  Option.match({ onNone: () => Effect.sync(drawIndex), onSome: opened }),
);

Effect.runFork(askedScene);
