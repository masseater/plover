/** @hime5 plover-todo.stage.count-down.from */
const FROM = 3;

/** @hime5 plover-todo.stage.count-down.single-unit */
const SINGLE_UNIT = 1;

/** @internal */
export const leftAt = (progress: number): string =>
  String(Math.max(SINGLE_UNIT, FROM - Math.floor(progress * FROM)));
