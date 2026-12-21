import {
  Application as AccessApplication,
  IdentityProvider as AccessIdentityProvider,
  Organization as AccessOrganization,
  Policy as AccessPolicy,
} from "@alchemy.run/cloudflare/Access";
import { CloudflareEnvironment } from "@alchemy.run/cloudflare/CloudflareEnvironment";
import { Effect, Option } from "effect";

import { MCP_PORTAL_STACK } from "#/api/index.ts";
import { OWNER_POLICY_STACK, ownerStack } from "#/reference-owner-stack/index.ts";

/** @hime5 cloudflare-site.owner-access.props */
export type OwnerAccessProps = Readonly<{
  id: string;
  name: string;
  host: string;
  loopbackClients: boolean;
}>;

/** @hime5 cloudflare-site.owner-access.mcp-props */
export type OwnerMcpAccessProps = Readonly<{
  id: string;
  name: string;
  host: string;
  portalServerId: string;
  serviceToken?: boolean;
}>;

/** @hime5 cloudflare-site.owner-access.application */
type OwnerApplication = Readonly<{
  id: string;
  name: string;
  host: string;
  serviceToken: boolean;
  accessTokenLifetime: string;
  dynamicClientRegistration: Readonly<{
    allowedUris: readonly string[];
    allowAnyOnLocalhost: boolean;
    allowAnyOnLoopback: boolean;
  }>;
}>;

/** @hime5 cloudflare-site.owner-access.session-duration */
const SESSION_DURATION = "720h";

/** @hime5 cloudflare-site.owner-access.site-token-lifetime */
const SITE_TOKEN_LIFETIME = "15m";

/** @hime5 cloudflare-site.owner-access.mcp-token-lifetime */
const MCP_TOKEN_LIFETIME = "1h";

/** @hime5 cloudflare-site.owner-access.broker-callback */
const BROKER_CALLBACK = "https://credentials.masseater.dev/access-oauth/callback";

/** @hime5 cloudflare-site.owner-access.mcp-client-callbacks */
const MCP_CLIENT_CALLBACKS = [
  "https://claude.ai/api/mcp/auth_callback",
  "https://agent.meta.ai/api/hatch/oauth/callback",
  "https://oauth-callbacks.cloudflareaccess.com/cdn-cgi/access/outbound-oauth-callback",
  "https://oauth-redirect.googleusercontent.com/r/*",
  "https://oauth-redirect-sandbox.googleusercontent.com/r/*",
  "https://oauth-redirect-test.googleusercontent.com/r/*",
  "https://oauth-redirect.googleusercontent.com/a/*",
  "https://oauth-redirect-sandbox.googleusercontent.com/a/*",
  "https://oauth-redirect-test.googleusercontent.com/a/*",
];

const portalCallback = (accountId: string, serverId: string): string =>
  `https://dash.cloudflare.com/${accountId}/one/access-controls/ai-controls/mcp-server/oauth-callback/${serverId}`;

const ownerApplication = Effect.fn(function* ownerApplication({
  id,
  name,
  host,
  serviceToken,
  accessTokenLifetime,
  dynamicClientRegistration,
}: OwnerApplication) {
  const holder = yield* ownerStack;
  const owner = yield* AccessPolicy.ref("OwnerPolicy", OWNER_POLICY_STACK);
  const agents = yield* Effect.when(
    AccessPolicy.ref("McpPortalServiceTokenPolicy", MCP_PORTAL_STACK),
    Effect.succeed(serviceToken),
  );
  const google = yield* AccessIdentityProvider.ref("Google", holder);
  return yield* AccessApplication(id, {
    name,
    type: "self_hosted",
    domain: host,
    destinations: [{ type: "public", uri: host }],
    sessionDuration: SESSION_DURATION,
    allowedIdps: [google.identityProviderId],
    autoRedirectToIdentity: true,
    sameSiteCookieAttribute: "lax",
    httpOnlyCookieAttribute: true,
    policies: [owner, ...Option.toArray(agents)],
    oauthConfiguration: {
      enabled: true,
      grant: { sessionDuration: SESSION_DURATION, accessTokenLifetime },
      dynamicClientRegistration: {
        enabled: true,
        allowedUris: [...dynamicClientRegistration.allowedUris],
        allowAnyOnLocalhost: dynamicClientRegistration.allowAnyOnLocalhost,
        allowAnyOnLoopback: dynamicClientRegistration.allowAnyOnLoopback,
      },
    },
  });
});

const accessBindings = Effect.fn(function* accessBindings(application: AccessApplication) {
  const holder = yield* ownerStack;
  const team = yield* AccessOrganization.ref("ZeroTrust", holder);
  return { ACCESS_TEAM_DOMAIN: team.authDomain, ACCESS_AUDIENCE: application.aud };
});

export const ownerAccess = Effect.fn(function* ownerAccess({
  id,
  name,
  host,
  loopbackClients,
}: OwnerAccessProps) {
  const application = yield* ownerApplication({
    id,
    name,
    host,
    serviceToken: false,
    accessTokenLifetime: SITE_TOKEN_LIFETIME,
    dynamicClientRegistration: {
      allowedUris: [BROKER_CALLBACK],
      allowAnyOnLocalhost: false,
      allowAnyOnLoopback: loopbackClients,
    },
  });
  return yield* accessBindings(application);
});

export const ownerMcpAccess = Effect.fn(function* ownerMcpAccess({
  id,
  name,
  host,
  portalServerId,
  serviceToken = false,
}: OwnerMcpAccessProps) {
  const { accountId } = yield* yield* CloudflareEnvironment;
  const application = yield* ownerApplication({
    id,
    name,
    host,
    serviceToken,
    accessTokenLifetime: MCP_TOKEN_LIFETIME,
    dynamicClientRegistration: {
      allowedUris: [
        BROKER_CALLBACK,
        ...MCP_CLIENT_CALLBACKS,
        portalCallback(accountId, portalServerId),
      ],
      allowAnyOnLocalhost: true,
      allowAnyOnLoopback: true,
    },
  });
  return yield* accessBindings(application);
});
