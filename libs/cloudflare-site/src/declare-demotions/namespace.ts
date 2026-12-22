import { Namespace as KvNamespace } from "@alchemy.run/cloudflare/KV";
import { RemovalPolicy } from "alchemy";
import { Effect } from "effect";

import { DEMOTIONS_TITLE } from "#/name-demotions/index.ts";

export const demotionsNamespace = Effect.fn(function* demotionsNamespace() {
  return yield* KvNamespace("GovernorDemotions", { title: DEMOTIONS_TITLE }).pipe(
    RemovalPolicy.protect(),
  );
});
