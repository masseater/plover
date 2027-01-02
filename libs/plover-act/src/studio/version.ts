import type { BakedAct } from "@r_masseater/plover-ui/act";
import { Array as Arr, Effect, String as Str, pipe } from "effect";
import type { Browser } from "playwright-core";

import type { Billing, Telling } from "#/billing/index.ts";
import type { ActFailure } from "#/open-browser/index.ts";
import { distill } from "#/studio/distill-act/index.ts";
import type { Distilled } from "#/studio/distill-act/index.ts";

import { problemsIn } from "./checks.ts";
import { ORIGIN } from "./door.ts";
import type { Stock } from "./door.ts";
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
interface Version extends Distilled {
  readonly locales: readonly string[];
}

/** @internal */
export const versionOf = (
  { browser, stock, mark }: Baking,
  sizes: readonly Size[],
  billing: Billing,
): ((
  tellings: Arr.NonEmptyReadonlyArray<Telling>,
  order: number,
) => Effect.Effect<Version, ActFailure>) =>
  Effect.fnUntraced(function* version(
    tellings: Arr.NonEmptyReadonlyArray<Telling>,
    order: number,
  ): Effect.fn.Return<Version, ActFailure> {
    const { name, clock, stage, still } = billing;
    const [{ locale }] = tellings;
    const call = { name, locale };
    const takes = yield* takesOf(browser, stock, sizes)(billing, call);
    const made = distill(takes, { id: `${name}-${mark}-${order}`, still });
    const { score, problems } = made;
    const css = pipe(made.css, Arr.map(Str.replaceAll(ORIGIN, "")));
    const act: BakedAct = {
      kind: "baked",
      clock,
      stage,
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
