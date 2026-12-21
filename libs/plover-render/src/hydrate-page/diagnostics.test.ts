import type { Attributes } from "@opentelemetry/api";
import { Context, Effect, Layer, Schema } from "effect";
import { Component, MessageLog, Query, UiSchema } from "effect/ui";
import { Locator, TestHost } from "effect/ui/testing";
import { expect, test } from "vite-plus/test";

import { diagnostics } from "./diagnostics.ts";

/** @hime5 plover.diagnostics.test.player-message */
const PlayerMessage = UiSchema.TaggedEnum({ Ignored: {} });

/** @hime5 plover.diagnostics.test.parent-message */
const ParentMessage = UiSchema.TaggedEnum({ ClickedRekey: {}, ClickedCount: {} });

const Player = Component.define({
  name: "Player",
  props: Schema.Struct({ id: Schema.String }),
  model: Schema.Struct({}),
  message: PlayerMessage,
}).make({
  init: () => ({}),
  update: { Ignored: (step) => step.model },
  view: (html) => html.el("p").children(`player ${html.props.id}`),
});

const Parent = Component.define({
  name: "Parent",
  model: Schema.Struct({ id: Schema.String, clicks: Schema.String }),
  message: ParentMessage,
}).make({
  init: () => ({ id: "first", clicks: "" }),
  update: {
    ClickedRekey: (step) => step.evolve({ id: "second" }),
    ClickedCount: (step) => step.evolve({ clicks: (clicks) => `${clicks}.` }),
  },
  view: (html, model) =>
    html.el(
      "main",
      html.el("button").on("click", ParentMessage.ClickedRekey()).children("rekey"),
      html.el("button").on("click", ParentMessage.ClickedCount()).children(`count${model.clicks}`),
      Player(html, { key: model.id, props: { id: model.id } }),
    ),
});

/** @hime5 plover.diagnostics.test.emitted */
type Emitted = Readonly<{ eventName: string; attributes: Attributes }>;

/** @hime5 plover.diagnostics.test.sinks */
type Sinks = Readonly<{
  log: MessageLog.MessageLog;
  problems: (problem: Query.Problem.Any) => void;
}>;

const emittedBy = <Failure>(
  feed: (sinks: Sinks) => Effect.Effect<void, Failure>,
): Effect.Effect<readonly Emitted[], Failure> =>
  Effect.gen(function* emitted() {
    const events: Emitted[] = [];
    const context = yield* Layer.build(
      diagnostics((eventName, attributes) => {
        events.push({ eventName, attributes });
      }),
    );
    yield* feed({
      log: Context.get(context, MessageLog.MessageLog),
      problems: Context.get(context, Query.Problems),
    });
    return events;
  }).pipe(Effect.scoped);

type SettleFailure = Effect.Error<typeof TestHost.settle>;

const logAfterClicking = (
  button: string,
): Effect.Effect<readonly MessageLog.Entry[], SettleFailure> =>
  Effect.gen(function* clicked() {
    const host = yield* Layer.build(TestHost.layer());
    const root = yield* TestHost.mount(Parent, {}).pipe(Effect.provide(host));
    Locator.fire(root.get(Locator.text(button)), "click");
    yield* TestHost.settle.pipe(Effect.provide(host));
    return root.log();
  }).pipe(Effect.scoped);

const clicking =
  (button: string) =>
  ({ log }: Sinks): Effect.Effect<void, SettleFailure> =>
    Effect.flatMap(logAfterClicking(button), (entries) =>
      Effect.forEach(
        entries,
        (entry) =>
          Effect.sync(() => {
            log.record(entry);
          }),
        {
          concurrency: 1,
          discard: true,
        },
      ),
    );

/** @hime5 plover.diagnostics.test.problem */
const PROBLEM = {
  _tag: "FetchRestarted",
  message: "restarted",
  query: "ListTodos",
  logKey: "ListTodos({})",
};

test("a child that one message mounts again under a new key is recorded with its path and component", () =>
  Effect.gen(function* rekeyed() {
    const events = yield* emittedBy(clicking("rekey"));

    expect(events).toStrictEqual([
      {
        eventName: "plover.component.remounted",
        attributes: {
          "plover.component.path": "/Parent/Player[second]",
          "plover.component.name": "Player",
        },
      },
    ]);
  }).pipe(Effect.runPromise));

test("a message that only updates the page records nothing", () =>
  Effect.gen(function* updated() {
    const events = yield* emittedBy(clicking("count"));

    expect(events).toStrictEqual([]);
  }).pipe(Effect.runPromise));

test("a query cache problem is recorded with the query and entry it names", () =>
  Effect.gen(function* problem() {
    const events = yield* emittedBy(({ problems }) =>
      Effect.sync(() => {
        problems(PROBLEM);
      }),
    );

    expect(events).toStrictEqual([
      {
        eventName: "plover.query.problem",
        attributes: {
          "plover.query.problem": "FetchRestarted",
          "plover.query.message": "restarted",
          "plover.query.name": "ListTodos",
          "plover.query.log_key": "ListTodos({})",
        },
      },
    ]);
  }).pipe(Effect.runPromise));
