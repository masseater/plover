import { Array as Arr, Effect, Option, pipe } from "effect";

import { HALF, NONE, ONE } from "#/arithmetic.ts";
import { EMPTY_BOX } from "#/take.ts";
import type { Box, Look } from "#/take.ts";

import { boxesOf } from "./boxes.ts";
import type { Actor } from "./cast.ts";
import type { PaintReader } from "./paint.ts";
import { originOf, poseOf } from "./pose.ts";
import type { Pose } from "./pose.ts";
import { STAGE } from "./stage.ts";

/**
 * @hime5 plover.plover-act.replay.frames.seen
 * @internal
 */
export interface Seen {
  readonly box: Box;
  readonly text: string;
  readonly displayed: boolean;
  readonly shown: boolean;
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
const LEVEL =
  "transform: none !important; translate: none !important; rotate: none !important; scale: none !important;";

/** @hime5 plover.plover-act.replay.frames.settled */
const SETTLED = "* { transition: none !important; }";

/** @hime5 plover.plover-act.replay.frames.steady-frames */
const STEADY_FRAMES = 12;

/** @hime5 plover.plover-act.replay.frames.resting */
const RESTING: Pose = { inline: 0, block: 0, turn: 0, across: 1, down: 1, skewed: false };

/** @hime5 plover.plover-act.replay.frames.center */
const CENTER = [HALF, HALF] as const;

const sheetOf = (text: string): Effect.Effect<CSSStyleSheet> =>
  Effect.promise(() => new CSSStyleSheet().replace(text));

/** @hime5 plover.plover-act.replay.frames.camera */
interface Camera {
  readonly stage: Element;
  readonly actors: readonly Actor[];
  readonly paint: PaintReader;
}

const measurer = ({ stage, actors }: Camera): Effect.Effect<() => readonly Box[]> =>
  Effect.gen(function* sheets() {
    const settled = yield* sheetOf(SETTLED);
    const level = yield* sheetOf(`${STAGE} * { ${LEVEL} }`);
    return () => {
      document.adoptedStyleSheets = [settled, level];
      const boxes = boxesOf(stage, actors);
      document.adoptedStyleSheets = [settled];
      stage.getBoundingClientRect();
      document.adoptedStyleSheets = [];
      return boxes;
    };
  });

/** @hime5 plover.plover-act.replay.frames.presence */
interface Presence {
  readonly text: string;
  readonly displayed: boolean;
  readonly shown: boolean;
}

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
export const cameraOf = (camera: Camera): Effect.Effect<() => Frame> =>
  measurer(camera).pipe(
    Effect.map((measured) => {
      const see = seenBy(camera);
      let boxes: readonly Box[] = [];
      let last = "";
      let count = 0;
      return () => {
        const presences = presencesOf(camera.actors);
        const now = signatureOf(presences);
        if (now !== last || count % STEADY_FRAMES === NONE) {
          boxes = measured();
        }
        last = now;
        count += ONE;
        return pipe(
          camera.actors,
          Arr.zipWith(presences, (actor, presence) => ({ actor, presence })),
          Arr.map(({ actor, presence }, order) => see(actor, boxes[order] ?? EMPTY_BOX, presence)),
        );
      };
    }),
  );
