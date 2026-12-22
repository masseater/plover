import { MutableRef, Option, Schema, pipe } from "effect";

import { ONE, ZERO } from "#/numbers.ts";

import { behavior } from "./behavior.ts";

/** @hime5 dorvelin.behaviors.hold-millis */
const HOLD = 500;

/** @hime5 dorvelin.behaviors.repeat-delay */
const DELAY = 400;

/** @hime5 dorvelin.behaviors.repeat-interval */
const INTERVAL = 60;

/** @hime5 dorvelin.behaviors.drift */
const DRIFT = 10;

/**
 * @hime5 dorvelin.behaviors.hold
 * @stability experimental
 */
export const Hold = Schema.Literals(["start", "held", "cancel"]);

/** @stability experimental */
export const holdSchema = (): typeof Hold => Hold;

/** @hime5 dorvelin.behaviors.press-ends */
const PRESS_ENDS = ["pointerup", "pointercancel", "pointerleave", "keyup", "blur"] as const;

/** @hime5 dorvelin.behaviors.pressing */
interface Pressing {
  readonly signal: AbortSignal;
  readonly start: () => void;
  readonly stop: () => void;
}

const onPress = (node: HTMLElement, { signal, start, stop }: Pressing): void => {
  node.addEventListener(
    "pointerdown",
    (event) => {
      if (event.button === ZERO) {
        start();
      }
    },
    { signal },
  );
  for (const name of PRESS_ENDS) {
    node.addEventListener(
      name,
      () => {
        stop();
      },
      { signal },
    );
  }
};

const onDrift = (node: HTMLElement, { signal, stop }: Omit<Pressing, "start">): void => {
  const from = MutableRef.make({ x: ZERO, y: ZERO });
  node.addEventListener(
    "pointerdown",
    ({ clientX, clientY }) => {
      MutableRef.set(from, { x: clientX, y: clientY });
    },
    { signal },
  );
  node.addEventListener(
    "pointermove",
    ({ clientX, clientY }) => {
      const { x, y } = MutableRef.get(from);
      if (Math.hypot(clientX - x, clientY - y) > DRIFT) {
        stop();
      }
    },
    { signal },
  );
};

const onPressKey = (node: HTMLElement, { signal, start }: Omit<Pressing, "stop">): void => {
  node.addEventListener(
    "keydown",
    ({ key, repeat }) => {
      if (!repeat && (key === "Enter" || key === " ")) {
        start();
      }
    },
    { signal },
  );
};

/** @hime5 dorvelin.behaviors.timer */
interface Timer {
  readonly runs: () => boolean;
  readonly set: (millis: number, act: () => void) => void;
  readonly clear: () => boolean;
}

const timer = (after: (millis: number, act: () => void) => () => void): Timer => {
  const waiting = MutableRef.make(Option.none<() => void>());
  return {
    runs: () => pipe(MutableRef.get(waiting), Option.isSome),
    set: (millis, act): void => {
      const stop = after(millis, () => {
        MutableRef.set(waiting, Option.none());
        act();
      });
      MutableRef.set(waiting, Option.some(stop));
    },
    clear: () =>
      pipe(
        MutableRef.getAndSet(waiting, Option.none()),
        Option.map((stop) => {
          stop();
          return true;
        }),
        Option.isSome,
      ),
  };
};

/** @stability experimental */
export const TrackHold = behavior<typeof Hold.Type>()(
  "DorvelinTrackHold",
  { disabled: Schema.optional(Schema.Boolean), millis: Schema.optional(Schema.Finite) },
  ({ node, signal, latest, tell, after }) => {
    const waiting = timer(after);
    const held = MutableRef.make(false);
    const start = (): void => {
      const { millis = HOLD, disabled = false } = latest();
      if (disabled || waiting.runs()) {
        return;
      }
      MutableRef.set(held, false);
      tell("start");
      waiting.set(millis, () => {
        MutableRef.set(held, true);
        tell("held");
      });
    };
    const stop = (): void => {
      if (waiting.clear()) {
        tell("cancel");
      }
    };
    const swallow = (event: Event): void => {
      if (MutableRef.get(held)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    onPress(node, { signal, start, stop });
    onPressKey(node, { signal, start });
    onDrift(node, { signal, stop });
    node.addEventListener("click", swallow, { signal, capture: true });
    node.addEventListener("contextmenu", swallow, { signal });
  },
);

/** @stability experimental */
export const TrackRepeat = behavior<number>()(
  "DorvelinTrackRepeat",
  {
    delay: Schema.optional(Schema.Finite),
    interval: Schema.optional(Schema.Finite),
    disabled: Schema.optional(Schema.Boolean),
  },
  ({ node, signal, latest, tell, after }) => {
    const waiting = timer(after);
    const repeat = (times: number, millis: number): void => {
      if (latest().disabled === true) {
        return;
      }
      tell(times);
      waiting.set(millis, () => {
        repeat(times + ONE, latest().interval ?? INTERVAL);
      });
    };
    const start = (): void => {
      repeat(ONE, latest().delay ?? DELAY);
    };
    const stop = (): void => {
      waiting.clear();
    };
    onPress(node, { signal, start, stop });
    node.addEventListener(
      "click",
      ({ detail }) => {
        if (detail === ZERO && latest().disabled !== true) {
          tell(ONE);
        }
      },
      { signal },
    );
  },
);
