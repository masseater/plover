import { Array as Arr, Option, Record as Rec, pipe } from "effect";

import { MIDWAY, NO_REMAINDER, PLACE_STEP, SINGLE_UNIT } from "#/arithmetic/index.ts";
import type { PaintReader } from "#/replay/paint.ts";
import { EMPTY_BOX } from "#/take/index.ts";
import type { Box, Look } from "#/take/index.ts";

import { boxesOf } from "./boxes.ts";
import type { Actor } from "./cast.ts";
import { originOf, poseOf } from "./pose.ts";
import type { Pose } from "./pose.ts";

/** @hime5 plover.plover-act.replay.frames.presence */
interface Presence {
  readonly text: string;
  readonly displayed: boolean;
  readonly shown: boolean;
}

/**
 * @hime5 plover.plover-act.replay.frames.seen
 * @internal
 */
export interface Seen extends Presence {
  readonly box: Box;
  readonly look: Look;
  readonly pose: Pose;
  readonly origin: readonly [number, number];
}

/**
 * @hime5 plover.plover-act.replay.frames.frame
 * @internal
 */
export type Frame = readonly Seen[];

/** @hime5 plover.plover-act.replay.frames.level */
const LEVEL = { transform: "none", translate: "none", rotate: "none", scale: "none" } as const;

/** @hime5 plover.plover-act.replay.frames.unmoved */
const UNMOVED = "; transition: none !important";

/** @hime5 plover.plover-act.replay.frames.still */
const STILL = `${UNMOVED}; transform: none !important; translate: none !important; rotate: none !important; scale: none !important`;

/** @hime5 plover.plover-act.replay.frames.steady-frames */
const STEADY_FRAMES = 3;

/** @hime5 plover.plover-act.replay.frames.resting */
const RESTING: Pose = { inline: 0, block: 0, turn: 0, across: 1, down: 1, skewed: false };

/** @hime5 plover.plover-act.replay.frames.center */
const CENTER = [MIDWAY, MIDWAY] as const;

/** @hime5 plover.plover-act.replay.frames.camera */
interface Camera {
  readonly stage: Element;
  readonly actors: readonly Actor[];
  readonly paint: PaintReader;
}

const isMoved = (element: Element): boolean => {
  const style = getComputedStyle(element);
  return pipe(
    Rec.keys(LEVEL),
    Arr.some((name) => style[name] !== LEVEL[name]),
  );
};

const heldStill = <Result>(
  stage: Element,
  elements: readonly Element[],
  work: () => Result,
): Result => {
  const looks = pipe(
    elements,
    Arr.map((element) => ({ element, look: element.getAttribute("style") ?? "" })),
  );
  const wear = (added: string): void => {
    for (const { element, look } of looks) {
      element.setAttribute("style", `${look}${added}`);
    }
    stage.ownerDocument.body.getBoundingClientRect();
  };
  wear(STILL);
  const result = work();
  wear(UNMOVED);
  wear("");
  return result;
};

const measured = ({ stage, actors }: Camera): readonly Box[] => {
  const leveled = pipe(
    [...stage.querySelectorAll("*")],
    Arr.filter(isMoved),
    Arr.map((element) => element.animate([LEVEL, LEVEL], { duration: SINGLE_UNIT, fill: "both" })),
  );
  const stubborn = pipe([...stage.querySelectorAll("*")], Arr.filter(isMoved));
  const boxes = heldStill(stage, stubborn, () => boxesOf(stage, actors));
  for (const animation of leveled) {
    animation.cancel();
  }
  return boxes;
};

const presencesOf = (actors: readonly Actor[]): readonly Presence[] => {
  const found: Presence[] = [];
  for (const actor of actors) {
    const { display, visibility } = getComputedStyle(actor.element);
    const under = pipe(
      Arr.get(found, actor.parent),
      Option.match({ onNone: () => true, onSome: ({ displayed }) => displayed }),
    );
    const displayed = under && display !== "none";
    found.push({
      text: actor.wording(),
      displayed,
      shown: displayed && visibility === "visible",
    });
  }
  return found;
};

const signatureOf = (presences: readonly Presence[]): string =>
  pipe(
    presences,
    Arr.map(({ text, displayed }) => `${text} ${displayed}`),
    Arr.join("\n"),
  );

const posedOf = ({ kind }: Actor, style: CSSStyleDeclaration, box: Box): Pose => {
  if (kind === "box" && style.display === "inline") {
    return RESTING;
  }
  return poseOf(style, box);
};

const seenBy =
  ({ paint }: Camera) =>
  (actor: Actor, box: Box, presence: Presence): Seen => {
    if (Option.isSome(actor.words)) {
      return { ...presence, box, look: {}, pose: RESTING, origin: CENTER };
    }
    const style = getComputedStyle(actor.element);
    return {
      ...presence,
      box,
      look: paint.look(style),
      pose: posedOf(actor, style, box),
      origin: originOf(style, box),
    };
  };

/** @internal */
export const cameraOf = (camera: Camera): (() => Frame) => {
  const see = seenBy(camera);
  let boxes: readonly Box[] = [];
  let last = "";
  let count = 0;
  return () => {
    const presences = presencesOf(camera.actors);
    const now = signatureOf(presences);
    if (now !== last || count % STEADY_FRAMES === NO_REMAINDER) {
      boxes = measured(camera);
    }
    last = now;
    count += PLACE_STEP;
    return pipe(
      camera.actors,
      Arr.zipWith(presences, (actor, presence) => ({ actor, presence })),
      Arr.map(({ actor, presence }, order) => see(actor, boxes[order] ?? EMPTY_BOX, presence)),
    );
  };
};
