import { speculationRulesPath } from "@r_masseater/plover-model/config/index.ts";
import { Boolean as Bool, Layer } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";

import { base } from "#/remotes/index.ts";

import { anyPublished, pageSecurityFor } from "./page-security.ts";
import type { Declared } from "./page-security.ts";

/** @hime5 plover.speculation-rules.rules */
const RULES = '{"prerender":[{"where":{"href_matches":"/*"},"eagerness":"moderate"}]}';

/** @hime5 plover.speculation-rules.rules-type */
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

/** @internal */
export const pageRulesFor = (
  apps: readonly Declared[],
): Layer.Layer<never, never, HttpRouter.HttpRouter> =>
  Layer.mergeAll(pageSecurityFor(apps), speculationRulesFor(apps));
