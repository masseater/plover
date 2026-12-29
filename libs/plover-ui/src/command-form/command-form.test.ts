// @vitest-environment happy-dom
import {
  Array as Arr,
  Context,
  Effect,
  Function,
  Layer,
  Option,
  Predicate,
  Schema,
  Scheduler,
  Stream,
} from "effect";
import { Command, Route, Router, UiSchema } from "effect/ui";
import { BrowserHost, BrowserRouter, Html, HtmlScheduler } from "effect/ui/html";
import { HtmlLocator } from "effect/ui/html/testing";
import { expect, test } from "vite-plus/test";

import { LeaveGuard } from "./command-form.ts";
import { UndoNotice, undoEvents } from "./undo.ts";

/** @hime5 plover.design-system.command-form.test.guarded-route */
const GuardedRoute = Route.union({
  Home: Route.make("/"),
  About: Route.make("/about"),
});

const appears = <Found>(probe: () => Option.Option<Found>): Effect.Effect<Found> =>
  Effect.callback<Found>((resume) => {
    const settle = (observer: MutationObserver): void => {
      Option.match(probe(), {
        onNone: Function.constVoid,
        onSome: (found) => {
          observer.disconnect();
          resume(Effect.succeed(found));
        },
      });
    };
    const observer = new MutationObserver((_records, self) => {
      settle(self);
    });

    observer.observe(document.body, { attributes: true, childList: true, subtree: true });
    settle(observer);

    return Effect.sync(() => {
      observer.disconnect();
    });
  });

/** @hime5 plover.design-system.command-form.test.routing */
const routing = Effect.suspend(() => {
  globalThis.history.replaceState({}, "", "/");
  return Layer.build(BrowserRouter.layer({ routes: GuardedRoute, warnOnUnload: false }));
});

/** @hime5 plover.design-system.command-form.test.yielding */
const yielding = Effect.provideService(Scheduler.Scheduler, HtmlScheduler.make({ budget: 0 }));

/** @hime5 plover.design-system.command-form.test.mounted-guard */
const mountGuard = Effect.gen(function* mountGuard() {
  const context = yield* routing;
  yield* BrowserHost.mountEffect(LeaveGuard, { dirty: true }, document.body).pipe(
    Effect.provideContext(context),
    yielding,
  );
  return Context.get(context, Router.Router);
});

const arrivedAt = (router: typeof Router.Router.Service, tag: string): Effect.Effect<boolean> =>
  router.changes.pipe(
    Stream.filter((location) => Predicate.isTagged(location.route, tag)),
    Stream.runHead,
    Effect.map(Option.isSome),
  );

test("confirming Leave navigates when the scheduler yields between tasks", () =>
  Effect.gen(function* confirmLeave() {
    const router = yield* mountGuard;

    yield* appears(() => Option.liftPredicate(router, (held) => held.reporting()));

    const outcome = yield* router.push(GuardedRoute.About());

    expect(outcome).toBe("blocked");

    const leave = yield* appears(() =>
      Arr.head(HtmlLocator.queryAllByRole(document.body, "button", { name: "Leave" })),
    );

    HtmlLocator.click(leave);

    const isThere = yield* arrivedAt(router, "About");

    expect(isThere).toBe(true);
  }).pipe(Effect.scoped, Effect.runPromise));

test("a form that stays after a confirmed leave asks again before the next one", () =>
  Effect.gen(function* leaveTwice() {
    const router = yield* mountGuard;

    yield* appears(() => Option.liftPredicate(router, (held) => held.reporting()));
    yield* router.push(GuardedRoute.About());

    const leave = yield* appears(() =>
      Arr.head(HtmlLocator.queryAllByRole(document.body, "button", { name: "Leave" })),
    );
    HtmlLocator.click(leave);
    yield* arrivedAt(router, "About");
    yield* Effect.sleep("50 millis");

    const outcome = yield* router.push(GuardedRoute.Home());

    expect(outcome).toBe("blocked");
  }).pipe(Effect.scoped, Effect.runPromise));

/** @hime5 plover.design-system.command-form.test.clear-message */
const ClearMessage = UiSchema.TaggedEnum({ Told: { event: undoEvents() }, Cleared: {} });

/** @hime5 plover.design-system.command-form.test.cleared */
const cleared: string[] = [];

/** @hime5 plover.design-system.command-form.test.clear-all */
const ClearAll = Command.make("ClearAll", {}, (): Effect.Effect<typeof ClearMessage.Type> =>
  Effect.sleep("30 millis").pipe(
    Effect.andThen(Effect.sync(() => cleared.push("all"))),
    Effect.as(ClearMessage.Cleared()),
  ),
);

/** @hime5 plover.design-system.command-form.test.clearing */
const Clearing = Html.component({
  name: "Clearing",
  model: Schema.Struct({ open: Schema.Boolean }),
  message: ClearMessage,
}).make({
  init: () => ({ open: true }),
  update: {
    Told: (step, { event }) =>
      undoEvents().match(event, {
        Undone: () => step.evolve({ open: false }),
        Committed: () => step.evolve({ open: false }).run(ClearAll.make({})),
      }),
    Cleared: (step) => step.model,
  },
  view: (html, { open }) =>
    UndoNotice(html, {
      props: { open, busy: html.isRunning(ClearAll), label: "All cleared" },
      onEmit: (event) => ClearMessage.Told({ event }),
    }),
});

test("following a link while an undo notice is open sends its command before the page is left", () =>
  Effect.gen(function* leaving() {
    const context = yield* routing;
    yield* BrowserHost.mountEffect(Clearing, {}, document.body).pipe(
      Effect.provideContext(context),
      yielding,
    );
    const router = Context.get(context, Router.Router);
    yield* appears(() => Option.liftPredicate(router, (held) => held.reporting()));
    const outcome = yield* router.push(GuardedRoute.About());

    expect({ outcome, cleared }).toStrictEqual({ outcome: "blocked", cleared: [] });

    const isThere = yield* arrivedAt(router, "About");

    expect({ isThere, cleared }).toStrictEqual({ isThere: true, cleared: ["all"] });
  }).pipe(Effect.scoped, Effect.runPromise));
