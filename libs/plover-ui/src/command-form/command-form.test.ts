// @vitest-environment happy-dom
import {
  Array as Arr,
  Context,
  Effect,
  Function,
  Layer,
  Option,
  Predicate,
  Scheduler,
  Stream,
} from "effect";
import { Route, Router } from "effect/ui";
import { BrowserHost, BrowserRouter, HtmlScheduler } from "effect/ui/html";
import { HtmlLocator } from "effect/ui/html/testing";
import { expect, test } from "vite-plus/test";

import { LeaveGuard } from "./command-form.ts";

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

/** @hime5 plover.design-system.command-form.test.mounted-guard */
const mountGuard = Effect.gen(function* mountGuard() {
  globalThis.history.replaceState({}, "", "/");

  const context = yield* Layer.build(
    BrowserRouter.layer({ routes: GuardedRoute, warnOnUnload: false }),
  );

  yield* BrowserHost.mountEffect(LeaveGuard, { dirty: true }, document.body).pipe(
    Effect.provideContext(context),
    Effect.provideService(Scheduler.Scheduler, HtmlScheduler.make({ budget: 0 })),
  );

  return Context.get(context, Router.Router);
});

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

    const arrived = yield* router.changes.pipe(
      Stream.filter((location) => Predicate.isTagged(location.route, "About")),
      Stream.runHead,
    );

    expect(Option.isSome(arrived)).toBe(true);
  }).pipe(Effect.scoped, Effect.runPromise));
