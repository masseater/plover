import { Policy as AccessPolicy } from "@alchemy.run/cloudflare/Access";
import { RemovalPolicy } from "alchemy";
import { adopt } from "alchemy/AdoptPolicy";
import { Config, Effect, Redacted } from "effect";

export const ownerPolicy = Effect.fn(function* ownerPolicy(appName: string) {
  const email = yield* Config.Redacted("OWNER_EMAIL");
  return yield* AccessPolicy("OwnerPolicy", {
    name: `${appName}-owner`,
    decision: "allow",
    include: [{ email: Redacted.value(email) }],
  }).pipe(adopt(true), RemovalPolicy.protect());
});
