/** @hime5 plover-todo.stage.count-down.from */
const FROM = 3;

/** @hime5 plover-todo.stage.count-down.last */
const LAST = 1;

/** @internal */
export const countDown = (root: HTMLElement, progress: () => number): void => {
  const step = (): void => {
    const left = Math.max(LAST, FROM - Math.floor(progress() * FROM));
    for (const count of root.querySelectorAll(".count")) {
      count.textContent = String(left);
    }
    requestAnimationFrame(step);
  };
  step();
};
