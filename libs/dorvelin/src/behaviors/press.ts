import { MutableRef, Option, Schema, pipe } from "effect";

import { behavior } from "#/behavior.ts";
import { KEY } from "#/keys.ts";
import { ONE, ZERO } from "#/numbers.ts";

import { swallow } from "./swallow.ts";

/** @hime5 dorvelin.behaviors.hold-millis */
const HOLD = 500;

/** @hime5 dorvelin.behaviors.repeat-delay */
const DELAY = 400;

/** @hime5 dorvelin.behaviors.repeat-interval */
const INTERVAL = 60;

/** @hime5 dorvelin.behaviors.drift */
const DRIFT = 10;

/** @stability experimental */
export const holdSchema = (): Schema.Literals<readonly ["start", "held", "cancel"]> =>
  Schema.Literals(["start", "held", "cancel"]);

/** @hime5 dorvelin.behaviors.press-ends */
const PRESS_ENDS = ["pointerup", "pointercancel", "pointerleave", "keyup", "blur"];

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
      if (!repeat && (key === KEY.Enter || key === KEY.Space)) {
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

/** @hime5 dorvelin.behaviors.swallowing */
interface Swallowing {
  readonly holds: (held: boolean) => void;
  readonly presses: (pressed: boolean) => void;
}

const swallowingHeld = (node: HTMLElement, signal: AbortSignal): Swallowing => {
  const held = MutableRef.make(false);
  const pressed = MutableRef.make(false);
  const drops = (): boolean => MutableRef.get(held);
  const dropsClick = (): boolean => {
    if (MutableRef.get(pressed)) {
      return drops();
    }
    return MutableRef.getAndSet(held, false);
  };
  const forget = (): void => {
    MutableRef.set(held, false);
  };
  node.addEventListener("pointerdown", forget, { signal });
  swallow(node, "click", { signal, drops: dropsClick });
  swallow(node, "contextmenu", { signal, drops });
  return {
    holds: (now): void => {
      MutableRef.set(held, now);
    },
    presses: (now): void => {
      MutableRef.set(pressed, now);
    },
  };
};

/** @stability experimental */
export const TrackHold = behavior<ReturnType<typeof holdSchema>["Type"]>()(
  "DorvelinTrackHold",
  { disabled: Schema.optional(Schema.Boolean), millis: Schema.optional(Schema.Finite) },
  ({ node, signal, latest, tell, after }) => {
    const waiting = timer(after);
    const { holds, presses } = swallowingHeld(node, signal);
    const start = (): void => {
      const { millis = HOLD, disabled = false } = latest();
      if (disabled || waiting.runs()) {
        return;
      }
      holds(false);
      presses(true);
      tell("start");
      waiting.set(millis, () => {
        holds(true);
        tell("held");
      });
    };
    const stop = (): void => {
      presses(false);
      if (waiting.clear()) {
        tell("cancel");
      }
    };
    onPress(node, { signal, start, stop });
    onPressKey(node, { signal, start });
    onDrift(node, { signal, stop });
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
      waiting.clear();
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
