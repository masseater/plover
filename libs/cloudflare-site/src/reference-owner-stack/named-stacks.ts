/** @hime5 cloudflare-site.named-stacks.stack-ref */
export type StackRef = Readonly<{ stack: string; stage: string }>;

/** @hime5 cloudflare-site.named-stacks.prod */
export const PROD = "prod";

export const prodStage = (): typeof PROD => PROD;

/** @hime5 cloudflare-site.named-stacks.owner-policy-stack */
const OWNER_POLICY_STACK: StackRef = { stack: "masseater-dev-zone", stage: PROD };

export const ownerPolicyStack = (): StackRef => OWNER_POLICY_STACK;

/** @hime5 cloudflare-site.named-stacks.mcp-portal-stack */
const MCP_PORTAL_STACK: StackRef = { stack: "mcp-portal", stage: PROD };

export const mcpPortalStack = (): StackRef => MCP_PORTAL_STACK;
