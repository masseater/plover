import { Array as Arr, MutableRef, Option, Order, pipe } from "effect";

import { NONE } from "#/arithmetic/index.ts";

/** @hime5 plover.plover-act.replay.clock.seed */
const SEED = { start: 20_261, factor: 48_271, modulus: 2_147_483_647 };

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
  readonly advance: (to: number) => void;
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

const runTimers = (desk: Desk, to: number): void => {
  const next = dueBy(desk, to);
  if (Option.isSome(next)) {
    const { id, due, run } = next.value;
    MutableRef.set(desk.time, due);
    MutableRef.update(desk.timers, (tasks) => [...without(id)(tasks), ...again(next.value)]);
    run();
    runTimers(desk, to);
  }
};

const advanceTo =
  (desk: Desk) =>
  (to: number): void => {
    runTimers(desk, to);
    MutableRef.set(desk.time, to);
    for (const { run } of MutableRef.getAndSet(desk.frames, [])) {
      run();
    }
  };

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
  time: MutableRef.make(NONE),
  ids: MutableRef.make(NONE),
  frames: MutableRef.make<readonly Task[]>([]),
  timers: MutableRef.make<readonly Task[]>([]),
});

/** @internal */
export const installClock = (): VirtualClock => {
  const desk = newDesk();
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
  Object.assign(performance, { now });
  Object.assign(Date, { now });
  Object.assign(Math, { random: seeded() });
  return { now, advance: advanceTo(desk) };
};
