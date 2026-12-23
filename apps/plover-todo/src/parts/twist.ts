import { Boolean as Bool } from "effect";

/** @internal */
export const twist = (branch: boolean, open: boolean): string => {
  if (!branch) {
    return "";
  }
  return Bool.match(open, { onFalse: () => "▸", onTrue: () => "▾" });
};
