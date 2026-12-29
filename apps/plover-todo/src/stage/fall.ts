import { Array as Arr, pipe } from "effect";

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

const startAt = (order: number): Block => ({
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

const moved = (block: Block, passed: number): Block => {
  const speed = block.speed + WORLD.gravity * passed;
  const y = block.y + speed * passed;
  if (y > WORLD.floor) {
    const turn = block.turn - block.turn * WORLD.settle * passed;
    return landed({ ...block, speed, turn });
  }
  return { ...block, speed, y };
};

const placed = (element: HTMLElement, { x, y, turn }: Block): void => {
  element.style.transform = `translate(${x}vw, ${GROUND} + ${y}vh)) rotate(${turn}deg)`;
};

/** @internal */
export const fall = (root: HTMLElement): void => {
  const elements = [...root.querySelectorAll<HTMLElement>(".block")];
  let blocks = pipe(
    elements,
    Arr.map((_element, order) => startAt(order)),
  );
  let before = performance.now();
  const step = (now: number): void => {
    const passed = Math.min(WORLD.frame, (now - before) / WORLD.second);
    before = now;
    blocks = pipe(
      blocks,
      Arr.map((block) => moved(block, passed)),
    );
    for (const [order, element] of elements.entries()) {
      placed(element, blocks[order] ?? startAt(order));
    }
    requestAnimationFrame(step);
  };
  step(before);
};
