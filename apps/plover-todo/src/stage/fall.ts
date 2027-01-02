/** @hime5 plover-todo.stage.fall.block */
interface Block {
  readonly x: number;
  readonly y: number;
  readonly speed: number;
  readonly turn: number;
}

/** @hime5 plover-todo.stage.fall.world */
const WORLD = {
  floor: 0,
  frame: 0.02,
  gravity: 420,
  bounce: -0.45,
  still: 14,
  settle: 9,
  second: 1000,
};

/** @hime5 plover-todo.stage.fall.start */
const START = { left: 12, gap: 13, height: -30, step: -26, turn: 38 };

/** @hime5 plover-todo.stage.fall.ground */
const GROUND = "calc(78vh - 10vw";

/** @stability experimental */
export const startAt = (order: number): Block => ({
  x: START.left + order * START.gap,
  y: START.height + order * START.step,
  speed: 0,
  turn: START.turn * Math.cos(order * Math.PI),
});

const landed = (block: Block): Block => {
  const speed = block.speed * WORLD.bounce;
  if (Math.abs(speed) < WORLD.still) {
    return { ...block, y: 0, speed: 0 };
  }
  return { ...block, y: 0, speed };
};

/** @stability experimental */
export const passedOf = (now: number, before: number): number =>
  Math.min(WORLD.frame, (now - before) / WORLD.second);

/** @stability experimental */
export const placeOf = ({ x, y, turn }: Block): string =>
  `translate(${x}vw, ${GROUND} + ${y}vh)) rotate(${turn}deg)`;

/** @stability experimental */
export const moved = (block: Block, passed: number): Block => {
  const speed = block.speed + WORLD.gravity * passed;
  const y = block.y + speed * passed;
  if (y > WORLD.floor) {
    const turn = block.turn - block.turn * WORLD.settle * passed;
    return landed({ ...block, speed, turn });
  }
  return { ...block, speed, y };
};
