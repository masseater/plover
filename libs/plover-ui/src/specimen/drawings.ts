import { ARRANGING } from "./arranging.ts";
import { BASICS } from "./basics.ts";
import { CHOOSING } from "./choosing.ts";
import { FOLLOWING } from "./following.ts";
import { READING } from "./reading.ts";
import { WRITING } from "./writing.ts";

/**
 * @hime5 plover.specimen.drawings
 * @internal
 */
export const DRAWINGS = {
  ...BASICS,
  ...ARRANGING,
  ...CHOOSING,
  ...FOLLOWING,
  ...READING,
  ...WRITING,
};
