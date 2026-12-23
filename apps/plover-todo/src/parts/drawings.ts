import { ARRANGING } from "./arranging.ts";
import { CHOOSING } from "./choosing.ts";
import { FOLLOWING } from "./following.ts";
import { WRITING } from "./writing.ts";

/**
 * @hime5 plover-todo.parts.drawings
 * @internal
 */
export const DRAWINGS = { ...ARRANGING, ...CHOOSING, ...FOLLOWING, ...WRITING };
