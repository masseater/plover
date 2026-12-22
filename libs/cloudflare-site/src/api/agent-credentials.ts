import { ServiceToken as AccessServiceToken } from "@alchemy.run/cloudflare/Access";
import { AccountApiToken } from "@alchemy.run/cloudflare/ApiToken";
import type { PermissionGroupName } from "@alchemy.run/cloudflare/ApiToken";
import { CloudflareEnvironment } from "@alchemy.run/cloudflare/CloudflareEnvironment";
import { Bucket as R2Bucket } from "@alchemy.run/cloudflare/R2";
import { RemovalPolicy } from "alchemy";
import { map, mapEffect } from "alchemy/Output";
import type { Output } from "alchemy/Output";
import { Effect, Option, Redacted } from "effect";

import {
  AGENT_CREDENTIALS_BUCKET,
  MCP_ACCESS_CLIENT_ID_KEY,
  MCP_ACCESS_CLIENT_SECRET_KEY,
} from "#/declare-service-token/index.ts";

import { BucketObject } from "./bucket-object.ts";

/** @hime5 cloudflare-site.agent-credentials.workers-ai-token-key */
const WORKERS_AI_TOKEN_KEY = "workers-ai-token";

/** @hime5 cloudflare-site.agent-credentials.workers-ai-permission-groups */
const WORKERS_AI_PERMISSION_GROUPS: PermissionGroupName[] = [
  "Workers AI Read",
  "Workers AI Write",
  "AI Gateway Run",
];

/** @hime5 cloudflare-site.agent-credentials.observability-permission-groups */
const OBSERVABILITY_PERMISSION_GROUPS: PermissionGroupName[] = [
  "Workers R2 Storage Read",
  "Workers Observability Read",
  "Workers Scripts Read",
];

/** @hime5 cloudflare-site.agent-credentials.mcp-portal-stack */
export const MCP_PORTAL_STACK = { stack: "mcp-portal", stage: "prod" } as const;

export const mcpPortalStack = (): typeof MCP_PORTAL_STACK => MCP_PORTAL_STACK;

const issued = (secret: Redacted.Redacted | undefined): Effect.Effect<Redacted.Redacted> =>
  Effect.fromOption(Option.fromNullishOr(secret)).pipe(Effect.orDie);

const mcpServiceToken = Effect.fn(function* mcpServiceToken(bucketName: Output<string>) {
  const token = yield* AccessServiceToken.ref("McpServiceToken", MCP_PORTAL_STACK);
  yield* BucketObject("McpAccessClientId", {
    bucketName,
    key: MCP_ACCESS_CLIENT_ID_KEY,
    value: token.clientId.pipe(map((clientId) => Redacted.make(clientId))),
  });
  yield* BucketObject("McpAccessClientSecret", {
    bucketName,
    key: MCP_ACCESS_CLIENT_SECRET_KEY,
    value: token.clientSecret.pipe(mapEffect(issued)),
  });
});

export const agentCredentials = Effect.fn(function* agentCredentials(appName: string) {
  const { accountId } = yield* yield* CloudflareEnvironment;
  const credentials = yield* R2Bucket("AgentCredentials", {
    name: AGENT_CREDENTIALS_BUCKET,
  }).pipe(RemovalPolicy.protect());
  const token = yield* AccountApiToken("WorkersAiCaller", {
    name: `${appName}-workers-ai-caller`,
    accountId,
    policies: [
      {
        effect: "allow",
        permissionGroups: WORKERS_AI_PERMISSION_GROUPS,
        resources: { [`com.cloudflare.api.account.${accountId}`]: "*" },
      },
      {
        effect: "allow",
        permissionGroups: OBSERVABILITY_PERMISSION_GROUPS,
        resources: { [`com.cloudflare.api.account.${accountId}`]: "*" },
      },
    ],
  });
  yield* BucketObject("WorkersAiToken", {
    bucketName: credentials.bucketName,
    key: WORKERS_AI_TOKEN_KEY,
    value: token.value,
  });
  yield* mcpServiceToken(credentials.bucketName);
});
