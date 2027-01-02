import { pipe } from "effect";
import { Mount } from "effect/ui";

import { TrackArea } from "#/behaviors/index.ts";
import type { AreaPoint } from "#/behaviors/index.ts";
import type { Hsv } from "#/color/index.ts";
import { isLocked } from "#/describe-choices/index.ts";
import { FULL_SHARE } from "#/numbers.ts";

import { PickFromScreen } from "./pick-from-screen.ts";
import { PickerMessage } from "./state.ts";
import type { Props } from "./state.ts";

type Mounted<Told> = Mount.Issued<typeof PickerMessage.Type, never, HTMLElement, Told>;

/** @internal */
export const pulling = (props: Props, { saturation, value }: Hsv): Mounted<typeof AreaPoint.Type> =>
  pipe(
    TrackArea({ x: saturation, y: FULL_SHARE - value, disabled: isLocked(props) }),
    Mount.map((point) => PickerMessage.Pulled({ point })),
  );

/** @internal */
export const fromScreen = (props: Props): Mounted<string> =>
  pipe(
    PickFromScreen({ disabled: isLocked(props) }),
    Mount.map((value) => PickerMessage.Chose({ value })),
  );
