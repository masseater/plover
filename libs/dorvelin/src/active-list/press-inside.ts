import { Schema, pipe } from "effect";
import { Mount } from "effect/ui";

import { behavior } from "#/behaviors/behavior.ts";

/** @hime5 dorvelin.active-list.press-inside */
const PressInside = behavior<string>()(
  "DorvelinPressInside",
  { value: Schema.String },
  ({ node, signal, latest, tell }) => {
    node.addEventListener(
      "click",
      (event) => {
        event.stopPropagation();
        tell(latest().value);
      },
      { signal },
    );
  },
);

/** @internal */
export const pressedInside = <Msg>(
  value: string,
  made: (value: string) => Msg,
): Mount.Issued<Msg, never, HTMLElement, string> =>
  pipe(
    PressInside({ value }),
    Mount.map((given) => made(given)),
  );
