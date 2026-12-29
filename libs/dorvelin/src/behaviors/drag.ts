import { Boolean as Bool, MutableRef, Option, Schema, Struct, pipe } from "effect";

import { KEY } from "#/keys.ts";
import { ONE, ZERO } from "#/numbers.ts";

import { swallow } from "./swallow.ts";

/** @hime5 dorvelin.behaviors.settled-phases */
const SETTLED = { start: false, move: false, end: true, cancel: true };

/**
 * @hime5 dorvelin.behaviors.phase
 * @stability experimental
 */
export const Phase = Schema.Literals(Struct.keys(SETTLED));

/** @stability experimental */
export const phaseSchema = (): typeof Phase => Phase;

/** @internal */
export type AnyPhase = typeof Phase.Type;

/** @stability experimental */
export const isSettled = (phase: AnyPhase): boolean => SETTLED[phase];

/** @hime5 dorvelin.behaviors.way */
export interface Way {
  readonly dx: number;
  readonly dy: number;
}

/**
 * @hime5 dorvelin.behaviors.step-args
 * @internal
 */
export const StepArgs = {
  step: Schema.optional(Schema.Finite),
  disabled: Schema.optional(Schema.Boolean),
};

/** @hime5 dorvelin.behaviors.pull */
export interface Pull extends Way {
  readonly phase: AnyPhase;
  readonly velocityX: number;
  readonly velocityY: number;
  readonly event: Event;
  readonly origin: Element;
  readonly x: number;
  readonly y: number;
}

/** @hime5 dorvelin.behaviors.held-pointer */
interface Held {
  readonly id: number;
  readonly origin: Element;
  readonly fromX: number;
  readonly fromY: number;
  readonly started: boolean;
  readonly x: number;
  readonly y: number;
  readonly at: number;
  readonly velocityX: number;
  readonly velocityY: number;
}

/** @hime5 dorvelin.behaviors.endings */
const ENDINGS = [
  { name: "pointerup", phase: "end" },
  { name: "pointercancel", phase: "cancel" },
] as const;

/** @hime5 dorvelin.behaviors.slack */
const SLACK = 3;

/** @hime5 dorvelin.behaviors.millis */
const MILLIS = 1000;

/** @hime5 dorvelin.behaviors.stale-millis */
const STALE = 80;

const moved = (held: Held, event: PointerEvent): Held => {
  const passed = Math.max(ONE, event.timeStamp - held.at) / MILLIS;
  return {
    ...held,
    x: event.clientX,
    y: event.clientY,
    at: event.timeStamp,
    velocityX: (event.clientX - held.x) / passed,
    velocityY: (event.clientY - held.y) / passed,
  };
};

const pullOf = (phase: AnyPhase, held: Held, event: Event): Pull => ({
  phase,
  dx: held.x - held.fromX,
  dy: held.y - held.fromY,
  velocityX: held.velocityX,
  velocityY: held.velocityY,
  event,
  origin: held.origin,
  x: held.x,
  y: held.y,
});

const rested = (held: Held, event: Event): Held => {
  if (event.timeStamp - held.at > STALE) {
    return { ...held, velocityX: ZERO, velocityY: ZERO };
  }
  return held;
};

/**
 * @hime5 dorvelin.behaviors.pull-options
 * @internal
 */
export interface PullOptions {
  readonly signal: AbortSignal;
  readonly accepts?: (event: PointerEvent) => boolean;
  readonly slack?: number;
  readonly pulled: (pull: Pull) => void;
}

const heldFrom = (event: PointerEvent, origin: Element, started: boolean): Held => ({
  id: event.pointerId,
  origin,
  fromX: event.clientX,
  fromY: event.clientY,
  started,
  x: event.clientX,
  y: event.clientY,
  at: event.timeStamp,
  velocityX: ZERO,
  velocityY: ZERO,
});

/** @hime5 dorvelin.behaviors.holding */
type Holding = MutableRef.MutableRef<Option.Option<Held>>;

const goingOn =
  (node: HTMLElement, holding: Holding, { slack = SLACK, pulled }: PullOptions) =>
  (event: PointerEvent): void => {
    pipe(
      MutableRef.get(holding),
      Option.filter(({ id }) => id === event.pointerId),
      Option.map((held) => {
        const next = moved(held, event);
        const away = Math.hypot(next.x - next.fromX, next.y - next.fromY);
        const starts = !next.started && away >= slack;
        MutableRef.set(holding, Option.some({ ...next, started: next.started || starts }));
        if (starts) {
          node.setPointerCapture(event.pointerId);
          pulled(pullOf("start", next, event));
        } else if (next.started) {
          pulled(pullOf("move", next, event));
        }
        return next;
      }),
    );
  };

const finishing =
  (holding: Holding, pulled: PullOptions["pulled"]) =>
  (phase: Exclude<AnyPhase, "start" | "move">, event: Event): void => {
    pipe(
      MutableRef.getAndSet(holding, Option.none()),
      Option.filter(({ started }) => started),
      Option.map((last) => {
        pulled(pullOf(phase, rested(last, event), event));
        return last;
      }),
    );
  };

const isHeldBy = (holding: Holding, pointer: number): boolean =>
  pipe(
    MutableRef.get(holding),
    Option.exists(({ id }) => id === pointer),
  );

const grabbing =
  (node: HTMLElement, holding: Holding, options: PullOptions) =>
  (event: PointerEvent): void => {
    const { accepts = (): boolean => true, slack = SLACK, pulled } = options;
    const { target } = event;
    const isTaken =
      pipe(MutableRef.get(holding), Option.isSome) && !isHeldBy(holding, event.pointerId);
    if (isTaken || event.button !== ZERO || !(target instanceof Element) || !accepts(event)) {
      return;
    }
    const held = heldFrom(event, target, slack === ZERO);
    MutableRef.set(holding, Option.some(held));
    if (held.started) {
      node.setPointerCapture(event.pointerId);
      pulled(pullOf("start", held, event));
    }
  };

/** @hime5 dorvelin.behaviors.click-wait */
const CLICK_WAIT = 300;

const swallowingClicks = (
  node: HTMLElement,
  signal: AbortSignal,
  pulled: PullOptions["pulled"],
): PullOptions["pulled"] => {
  const until = MutableRef.make(Number.NEGATIVE_INFINITY);
  node.addEventListener(
    "pointerdown",
    () => {
      MutableRef.set(until, Number.NEGATIVE_INFINITY);
    },
    { signal },
  );
  for (const { name } of ENDINGS) {
    node.ownerDocument.addEventListener(
      name,
      ({ timeStamp }) => {
        MutableRef.update(until, (last) => Math.min(last, timeStamp + CLICK_WAIT));
      },
      { signal },
    );
  }
  swallow(node, "click", {
    signal,
    drops: ({ timeStamp }) => timeStamp <= MutableRef.getAndSet(until, Number.NEGATIVE_INFINITY),
  });
  return (pull) => {
    if (!isSettled(pull.phase)) {
      MutableRef.set(until, Number.POSITIVE_INFINITY);
    }
    pulled(pull);
  };
};

/** @internal */
export const trackPull = (node: HTMLElement, given: PullOptions): void => {
  const { signal } = given;
  const options = { ...given, pulled: swallowingClicks(node, signal, given.pulled) };
  const holding = MutableRef.make(Option.none<Held>());
  const finish = finishing(holding, options.pulled);
  node.addEventListener("pointerdown", grabbing(node, holding, options), { signal });
  const { ownerDocument: page } = node;
  page.addEventListener("pointermove", goingOn(node, holding, options), { signal });
  for (const { name, phase } of ENDINGS) {
    page.addEventListener(
      name,
      (event) => {
        if (isHeldBy(holding, event.pointerId)) {
          finish(phase, event);
        }
      },
      { signal },
    );
  }
  page.addEventListener(
    "keydown",
    (event) => {
      if (event.key === KEY.Escape) {
        finish("cancel", event);
      }
    },
    { signal },
  );
};

/** @hime5 dorvelin.behaviors.arrow-ways */
const WAYS: Readonly<Record<string, Way>> = {
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
};

/** @hime5 dorvelin.behaviors.big-step */
const BIG = 10;

/** @internal */
export const arrowOf = (event: KeyboardEvent, step: number): Option.Option<Way> =>
  pipe(
    Option.fromUndefinedOr(WAYS[event.key]),
    Option.filter(() => !event.altKey && !event.ctrlKey && !event.metaKey),
    Option.map(({ dx, dy }) => {
      const size = Bool.match(event.shiftKey, { onFalse: () => step, onTrue: () => step * BIG });
      return { dx: dx * size, dy: dy * size };
    }),
  );

/** @internal */
export const onArrows = (
  node: HTMLElement,
  { signal, step }: Readonly<{ signal: AbortSignal; step: () => number }>,
  takes: (way: Way, event: KeyboardEvent) => boolean,
): void => {
  node.addEventListener(
    "keydown",
    (event) => {
      pipe(
        arrowOf(event, step()),
        Option.filter((way) => takes(way, event)),
        Option.map((way) => {
          event.preventDefault();
          return way;
        }),
      );
    },
    { signal },
  );
};
