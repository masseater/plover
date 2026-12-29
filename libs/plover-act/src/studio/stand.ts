import type { ActStage, BakedAct } from "@r_masseater/plover-ui/act";
import { Effect } from "effect";
import type { Scope } from "effect";
import type { Browser, Page } from "playwright-core";

import type { Call } from "#/billing/index.ts";
import type { ActFailure } from "#/open-browser/index.ts";

import { ask, pageAt, playbillIn } from "./door.ts";
import type { Screen, Stock } from "./door.ts";
import { stepsOf } from "./pace.ts";
import { houseFor } from "./screens.ts";
import type { House } from "./screens.ts";

/**
 * @hime5 plover.plover-act.studio.stand.staging
 * @internal
 */
export interface Staging {
  readonly browser: Browser;
  readonly stock: Stock;
  readonly call: Call;
  readonly act: BakedAct;
  readonly css: readonly string[];
}

/** @hime5 plover.plover-act.studio.stand.whole-page */
const WHOLE_PAGE: ActStage = "screen";

/** @internal */
export const houseOf = ({ act: { stage = WHOLE_PAGE } }: Staging): House => houseFor(stage);

/** @hime5 plover.plover-act.studio.stand.opened */
type Opened = (screen: Screen) => Effect.Effect<Page, ActFailure, Scope.Scope>;

/** @internal */
export const shot = (page: Page): Effect.Effect<string> =>
  Effect.promise(() => page.screenshot({ animations: "allow" })).pipe(
    Effect.map((png) => png.toString("base64")),
  );

const standingAt = ({ browser, stock }: Staging, screen: Screen): ReturnType<Opened> =>
  pageAt(browser, stock)(screen).pipe(Effect.tap(playbillIn));

/** @internal */
export const shownAt =
  (staging: Staging): Opened =>
  (screen) =>
    standingAt(staging, screen).pipe(
      Effect.tap((page) => ask("show")(page, staging.act, staging.css, staging.call.locale)),
    );

/** @internal */
export const rehearsedAt =
  (staging: Staging): Opened =>
  (screen) =>
    standingAt(staging, screen).pipe(
      Effect.tap((page) => ask("rehearse")(page, staging.call, stepsOf(staging.act.clock))),
    );
