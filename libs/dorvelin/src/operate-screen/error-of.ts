import { Array as Arr, Option, pipe } from "effect";

import { byIds } from "#/agent-marks/index.ts";
import { OPTION_ATTRIBUTE } from "#/describe-part/index.ts";

/** @hime5 dorvelin.operate-screen.own-invalid */
const OWN_INVALID = `[aria-invalid=true]:not(:scope [${OPTION_ATTRIBUTE}] *)`;

/** @internal */
export const errorOf = (anchors: readonly Element[]): Option.Option<string> =>
  pipe(
    anchors,
    Arr.flatMap((anchor) => [anchor, ...anchor.querySelectorAll(OWN_INVALID)]),
    Arr.filter((field) => field.matches("[aria-invalid=true]")),
    Arr.head,
    Option.map((field) =>
      pipe(
        byIds(field, "aria-errormessage"),
        Option.orElse(() => byIds(field, "aria-describedby")),
        Option.getOrElse(() => "invalid"),
      ),
    ),
  );
