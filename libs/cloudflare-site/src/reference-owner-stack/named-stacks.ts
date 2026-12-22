/** @hime5 cloudflare-site.named-stacks.owner-policy-stack */
const OWNER_POLICY_STACK = { stack: "masseater-dev-zone", stage: "prod" } as const;

export const ownerPolicyStack = (): typeof OWNER_POLICY_STACK => OWNER_POLICY_STACK;

/** @hime5 cloudflare-site.named-stacks.mcp-portal-stack */
const MCP_PORTAL_STACK = { stack: "mcp-portal", stage: "prod" } as const;

export const mcpPortalStack = (): typeof MCP_PORTAL_STACK => MCP_PORTAL_STACK;
