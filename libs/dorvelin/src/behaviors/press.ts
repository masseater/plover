import { Effect, MutableRef, Option, Schema, pipe } from "effect";

import { behavior } from "#/behavior.ts";
import { KEY } from "#/keys.ts";
import { NO_AMOUNT, ORIGIN, PLACE_STEP, SINGLE_UNIT } from "#/numbers.ts";

import { MAIN_BUTTON, Phase } from "./drag.ts";
import { clickLatch, swallow } from "./swallow.ts";

/** @hime5 dorvelin.behaviors.hold-millis */
const HOLD = 500;

/** @hime5 dorvelin.behaviors.repeat-delay */
const DELAY = 400;

/** @hime5 dorvelin.behaviors.repeat-interval */
const INTERVAL = 60;

/** @hime5 dorvelin.behaviors.drift */
const DRIFT = 10;

/** @hime5 dorvelin.behaviors.hold-step */
const HoldStep = Schema.Literals(["held", ...Phase.pick(["start", "cancel"]).literals]);

/** @stability experimental */
export const holdSchema = (): typeof HoldStep => HoldStep;

/** @hime5 dorvelin.behaviors.press-ends */
const PRESS_ENDS = ["pointerup", "pointercancel", "pointerleave", "keyup", "blur"];

/** @hime5 dorvelin.behaviors.pressing */
interface Pressing {
  readonly signal: AbortSignal;
  readonly start: () => void;
  readonly stop: () => void;
}

const onPress = (node: HTMLElement, { signal, start, stop }: Pressing): Effect.Effect<void> =>
  Effect.sync(() => {
    node.addEventListener(
      "pointerdown",
      (event) => {
        if (event.button === MAIN_BUTTON) {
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
  });

const onDrift = (
  node: HTMLElement,
  { signal, stop }: Omit<Pressing, "start">,
): Effect.Effect<void> =>
  Effect.sync(() => {
    const from = MutableRef.make({ x: NO_AMOUNT, y: NO_AMOUNT });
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
  });

const onPressKey = (
  node: HTMLElement,
  { signal, start }: Omit<Pressing, "stop">,
): Effect.Effect<void> =>
  Effect.sync(() => {
    node.addEventListener(
      "keydown",
      ({ key, repeat }) => {
        if (!repeat && (key === KEY.Enter || key === KEY.Space)) {
          start();
        }
      },
      { signal },
    );
  });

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

/** @hime5 dorvelin.behaviors.hold-ends */
const HOLD_ENDS = ["pointerup", "pointercancel", "keyup"];

/** @stability experimental */
export const TrackHold = behavior<typeof HoldStep.Type>()(
  "DorvelinTrackHold",
  { disabled: Schema.optional(Schema.Boolean), millis: Schema.optional(Schema.Finite) },
  ({ node, signal, latest, tell, after }) =>
    Effect.gen(function* attach() {
      const waiting = timer(after);
      const { open, close, isClosed } = yield* clickLatch(node, { signal, endings: HOLD_ENDS });
      yield* swallow(node, "contextmenu", { signal, drops: isClosed });
      const start = (): void => {
        const { millis = HOLD, disabled = false } = latest();
        if (disabled || waiting.runs()) {
          return;
        }
        open();
        tell("start");
        waiting.set(millis, () => {
          close();
          tell("held");
        });
      };
      const stop = (): void => {
        if (waiting.clear()) {
          tell("cancel");
        }
      };
      yield* onPress(node, { signal, start, stop });
      yield* onPressKey(node, { signal, start });
      yield* onDrift(node, { signal, stop });
    }),
);

/** @stability experimental */
export const TrackRepeat = behavior<number>()(
  "DorvelinTrackRepeat",
  {
    delay: Schema.optional(Schema.Finite),
    interval: Schema.optional(Schema.Finite),
    disabled: Schema.optional(Schema.Boolean),
  },
  ({ node, signal, latest, tell, after }) =>
    Effect.gen(function* attach() {
      const waiting = timer(after);
      const repeat = (times: number, millis: number): void => {
        if (latest().disabled === true) {
          return;
        }
        tell(times);
        waiting.set(millis, () => {
          repeat(times + PLACE_STEP, latest().interval ?? INTERVAL);
        });
      };
      const start = (): void => {
        waiting.clear();
        repeat(SINGLE_UNIT, latest().delay ?? DELAY);
      };
      const stop = (): void => {
        waiting.clear();
      };
      yield* onPress(node, { signal, start, stop });
      node.addEventListener(
        "click",
        ({ detail }) => {
          if (detail === ORIGIN && latest().disabled !== true) {
            tell(SINGLE_UNIT);
          }
        },
        { signal },
      );
    }),
);
