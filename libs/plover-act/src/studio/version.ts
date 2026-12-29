import type { ActNode, BakedAct } from "@r_masseater/plover-ui/design-system/index.ts";
import { Array as Arr, Effect, String as Str, pipe } from "effect";
import type { Browser } from "playwright-core";

import type { Billing, Telling } from "#/billing.ts";
import { distill } from "#/distill.ts";
import type { Problem } from "#/take.ts";

import { problemsIn } from "./checks.ts";
import { ORIGIN } from "./door.ts";
import type { ActFailure, Stock } from "./door.ts";
import type { Size } from "./screens.ts";
import { takesOf } from "./shoot.ts";

/**
 * @hime5 plover.plover-act.studio.version.baking
 * @internal
 */
export interface Baking {
  readonly browser: Browser;
  readonly stock: Stock;
  readonly mark: string;
}

/** @hime5 plover.plover-act.studio.version.version */
interface Version {
  readonly locales: readonly string[];
  readonly score: ActNode;
  readonly css: readonly string[];
  readonly problems: readonly Problem[];
}

/** @internal */
export const versionOf =
  ({ browser, stock, mark }: Baking, sizes: readonly Size[], billing: Billing) =>
  (
    tellings: Arr.NonEmptyReadonlyArray<Telling>,
    order: number,
  ): Effect.Effect<Version, ActFailure> =>
    Effect.gen(function* version() {
      const { name, clock, still } = billing;
      const [{ locale }] = tellings;
      const call = { name, locale };
      const takes = yield* takesOf(browser, stock, sizes)(billing, call);
      const made = distill(takes, { id: `${name}-${mark}-${order}`, still });
      const { score, problems } = made;
      const css = pipe(made.css, Arr.map(Str.replaceAll(ORIGIN, "")));
      const act: BakedAct = {
        kind: "baked",
        clock,
        still,
        images: {},
        scores: { [locale]: score },
      };
      const staging = { browser, stock, call, act, css };
      return {
        locales: pipe(
          tellings,
          Arr.map((telling) => telling.locale),
        ),
        score,
        css,
        problems: yield* problemsIn(staging, problems),
      };
    });
