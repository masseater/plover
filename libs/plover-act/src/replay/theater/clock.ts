import { Array as Arr, Effect, MutableRef, Option, Order, pipe } from "effect";

import { NO_AMOUNT, ORIGIN, PLACE_STEP } from "#/arithmetic/index.ts";

import type { Reel } from "./animations.ts";

/** @hime5 plover.plover-act.replay.clock.seed */
const SEED = { start: 20_261, factor: 48_271, modulus: 2_147_483_647 };

/** @hime5 plover.plover-act.src.replay.clock.answer-turns */
const ANSWER_TURNS = 32;

/** @hime5 plover.plover-act.replay.clock.task */
interface Task {
  readonly id: number;
  readonly due: number;
  readonly every: Option.Option<number>;
  readonly run: () => void;
}

/**
 * @hime5 plover.plover-act.replay.clock.virtual-clock
 * @internal
 */
export interface VirtualClock {
  readonly now: () => number;
  readonly advance: (to: number, reel: Reel) => Effect.Effect<void>;
}

/** @hime5 plover.plover-act.replay.clock.desk */
interface Desk {
  readonly time: MutableRef.MutableRef<number>;
  readonly ids: MutableRef.MutableRef<number>;
  readonly frames: MutableRef.MutableRef<readonly Task[]>;
  readonly timers: MutableRef.MutableRef<readonly Task[]>;
}

const seeded = (): (() => number) => {
  let last = SEED.start;
  return () => {
    last = (last * SEED.factor) % SEED.modulus;
    return last / SEED.modulus;
  };
};

const without =
  (id: number) =>
  (tasks: readonly Task[]): readonly Task[] =>
    pipe(
      tasks,
      Arr.filter((task) => task.id !== id),
    );

const dueBy = (desk: Desk, to: number): Option.Option<Task> =>
  pipe(
    MutableRef.get(desk.timers),
    Arr.filter(({ due }) => due <= to),
    Arr.sortWith(({ due }) => due, Order.Number),
    Arr.head,
  );

const later = (task: Task, wait: number): Task => ({ ...task, due: task.due + wait });

const again = (task: Task): readonly Task[] =>
  pipe(
    Option.toArray(task.every),
    Arr.map((wait) => later(task, wait)),
  );

/** @internal */
export const answered = (run: () => void, then: () => void): Effect.Effect<void> =>
  Effect.callback((resume) => {
    const afterTurns = (turns: number): void => {
      if (turns === ORIGIN) {
        then();
        resume(Effect.void);
      } else {
        queueMicrotask(() => {
          afterTurns(turns - PLACE_STEP);
        });
      }
    };
    run();
    afterTurns(ANSWER_TURNS);
  });

const runTimer = (desk: Desk, reel: Reel, task: Task): Effect.Effect<void> => {
  const { id, due, run } = task;
  const hold = (): void => {
    reel.seek(due);
  };
  return answered(() => {
    MutableRef.set(desk.time, due);
    MutableRef.update(desk.timers, (tasks) => [...without(id)(tasks), ...again(task)]);
    hold();
    run();
  }, hold);
};

const runTimers = (desk: Desk, reel: Reel, to: number): Effect.Effect<void> =>
  Option.match(dueBy(desk, to), {
    onNone: () => Effect.void,
    onSome: (task) =>
      runTimer(desk, reel, task).pipe(
        Effect.andThen(Effect.suspend(() => runTimers(desk, reel, to))),
      ),
  });

const advanceTo = (
  desk: Desk,
  painted: Effect.Effect<void>,
): ((to: number, reel: Reel) => Effect.Effect<void>) =>
  Effect.fnUntraced(function* advanced(to: number, reel: Reel): Effect.fn.Return<void> {
    const hold = (): void => {
      reel.seek(to);
    };
    yield* runTimers(desk, reel, to);
    MutableRef.set(desk.time, to);
    hold();
    if (reel.changed()) {
      yield* painted;
      hold();
    }
    yield* answered(() => {
      for (const { run } of MutableRef.getAndSet(desk.frames, [])) {
        run();
      }
    }, hold);
  });

/** @hime5 plover.plover-act.replay.clock.shortest-wait */
const SHORTEST_WAIT = 1;

const timerOf =
  (desk: Desk, repeats: boolean) =>
  (run: () => void, wait = SHORTEST_WAIT): number => {
    const id = MutableRef.incrementAndGet(desk.ids);
    const length = Math.max(wait, SHORTEST_WAIT);
    const every = Option.liftPredicate(length, () => repeats);
    const due = MutableRef.get(desk.time) + length;
    MutableRef.update(desk.timers, (tasks) => [...tasks, { id, due, every, run }]);
    return id;
  };

const frameOf =
  (desk: Desk) =>
  (run: (time: number) => void): number => {
    const id = MutableRef.incrementAndGet(desk.ids);
    const shown = (): void => {
      run(MutableRef.get(desk.time));
    };
    const task: Task = { id, due: MutableRef.get(desk.time), every: Option.none(), run: shown };
    MutableRef.update(desk.frames, (tasks) => [...tasks, task]);
    return id;
  };

const newDesk = (): Desk => ({
  time: MutableRef.make(NO_AMOUNT),
  ids: MutableRef.make(NO_AMOUNT),
  frames: MutableRef.make<readonly Task[]>([]),
  timers: MutableRef.make<readonly Task[]>([]),
});

const paintedBy = (frame: typeof requestAnimationFrame): Effect.Effect<void> =>
  Effect.callback((resume) => {
    frame(() => {
      resume(Effect.void);
    });
  });

/**
 * @hime5 plover.plover-act.replay.clock.install-clock
 * @internal
 */
export const installClock: Effect.Effect<VirtualClock> = Effect.sync(() => {
  const desk = newDesk();
  const painted = paintedBy(globalThis.requestAnimationFrame.bind(globalThis));
  const forget = (id: number): void => {
    MutableRef.update(desk.timers, without(id));
    MutableRef.update(desk.frames, without(id));
  };
  const now = (): number => MutableRef.get(desk.time);
  Object.assign(globalThis, {
    requestAnimationFrame: frameOf(desk),
    cancelAnimationFrame: forget,
    setTimeout: timerOf(desk, false),
    clearTimeout: forget,
    setInterval: timerOf(desk, true),
    clearInterval: forget,
  });
  Object.assign(globalThis.scheduler, {
    postTask: (run: () => void): Promise<void> => {
      queueMicrotask(run);
      return Promise.resolve();
    },
  });
  Object.assign(performance, { now });
  Object.assign(Date, { now: () => Math.floor(now()) });
  Object.assign(Math, { random: seeded() });
  return { now, advance: advanceTo(desk, painted) };
});
