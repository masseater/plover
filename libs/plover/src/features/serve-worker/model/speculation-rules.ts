import { Boolean as Bool, Layer } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";

import { speculationRulesPath } from "#/shared/config/index.ts";
import { base } from "#/shared/remotes/index.ts";

import { anyPublished } from "./page-security.ts";
import type { Declared } from "./page-security.ts";

const RULES = '{"prerender":[{"where":{"href_matches":"/*"},"eagerness":"moderate"}]}';

const RULES_TYPE = "application/speculationrules+json";

/** @internal */
export const speculationRulesFor = (
  apps: readonly Declared[],
): Layer.Layer<never, never, HttpRouter.HttpRouter> =>
  Bool.match(anyPublished(apps), {
    onTrue: () =>
      HttpRouter.add(
        "GET",
        speculationRulesPath(base),
        HttpServerResponse.text(RULES, { contentType: RULES_TYPE }),
      ),
    onFalse: () => Layer.empty,
  });
