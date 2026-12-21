import { fileURLToPath } from "node:url";

import { AccountApiToken } from "@alchemy.run/cloudflare/ApiToken";
import { CloudflareEnvironment } from "@alchemy.run/cloudflare/CloudflareEnvironment";
import { listTokensPermissionGroups } from "@distilled.cloud/cloudflare/accounts";
import { Array as Arr, Effect, Option, String as Str, pipe } from "effect";

import { PACKAGE_URL } from "#/package-url.ts";

/** @hime5 cloudflare-site.account-readers.api-directory */
const API_DIRECTORY = new URL("./src/api/", PACKAGE_URL);

/** @hime5 cloudflare-site.account-readers.web-analytics-token-env */
export type WebAnalyticsTokenEnv = Readonly<{ WEB_ANALYTICS_TOKEN: string }>;

export const webAnalyticsReader = Effect.fn(function* webAnalyticsReader(appName: string) {
  const { accountId } = yield* yield* CloudflareEnvironment;
  const token = yield* AccountApiToken("WebAnalyticsReader", {
    name: `${appName}-web-analytics-reader`,
    accountId,
    policies: [
      {
        effect: "allow",
        permissionGroups: ["Account Analytics Read"],
        resources: { [`com.cloudflare.api.account.${accountId}`]: "*" },
      },
    ],
  });
  const { Worker } = yield* Effect.promise(() => import("@alchemy.run/cloudflare/Workers"));
  return yield* Worker("WebAnalyticsToken", {
    limits: { cpuMs: 200 },
    name: `${appName}-web-analytics-token`,
    main: fileURLToPath(new URL("./web-analytics-token.ts", API_DIRECTORY)),
    logpush: true,
    workersDev: false,
    env: { WEB_ANALYTICS_TOKEN: token.value },
  });
});

/** @hime5 cloudflare-site.account-readers.cloudflare-reader */
const CLOUDFLARE_READER = "CloudflareReader";

/** @hime5 cloudflare-site.account-readers.account-scope */
const ACCOUNT_SCOPE = "com.cloudflare.api.account";

/** @hime5 cloudflare-site.account-readers.zone-scope */
const ZONE_SCOPE = "com.cloudflare.api.account.zone";

/** @hime5 cloudflare-site.account-readers.sub-token-forbidden */
const SUB_TOKEN_FORBIDDEN = new Set(["Account API Tokens Read"]);

const isReadPermission = (name: string): boolean =>
  Str.endsWith(" Read")(name) && !SUB_TOKEN_FORBIDDEN.has(name);

/** @internal */
export const cloudflareReader = Effect.fn(function* cloudflareReader(appName: string) {
  const { accountId } = yield* yield* CloudflareEnvironment;
  const account = `${ACCOUNT_SCOPE}.${accountId}`;
  const groups = yield* listTokensPermissionGroups({ accountId }).pipe(Effect.orDie);
  const readable = pipe(
    groups,
    Arr.filter((group) => group.isSelectable !== false),
    Arr.filter((group) => isReadPermission(group.name ?? "")),
  );
  const readGroups = (scope: string): { id: string }[] =>
    pipe(
      readable,
      Arr.filter((group) => Arr.contains(group.scopes ?? [], scope)),
      Arr.flatMap(({ id }) =>
        pipe(
          Option.fromNullishOr(id),
          Option.map((groupId) => ({ id: groupId })),
          Option.toArray,
        ),
      ),
    );
  return yield* AccountApiToken(CLOUDFLARE_READER, {
    name: `${appName}-cloudflare-reader`,
    accountId,
    policies: [
      {
        effect: "allow",
        permissionGroups: readGroups(ACCOUNT_SCOPE),
        resources: { [account]: "*" },
      },
      {
        effect: "allow",
        permissionGroups: readGroups(ZONE_SCOPE),
        resources: { [account]: { [`${ZONE_SCOPE}.*`]: "*" } },
      },
    ],
  });
});
