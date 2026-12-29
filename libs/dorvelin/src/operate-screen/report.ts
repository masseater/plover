import type { AgentPartView } from "./look.ts";

/**
 * @hime5 dorvelin.operate-screen.outcome
 * @stability experimental
 */
export type AgentOutcome =
  | "done"
  | "adjusted"
  | "sent"
  | "matched"
  | "refused"
  | "unchanged"
  | "unmatched"
  | "invalid"
  | "denied"
  | "needs-person"
  | "not-found"
  | "ambiguous";

/**
 * @hime5 dorvelin.operate-screen.step-report
 * @stability experimental
 */
export interface AgentStepReport {
  readonly part: string;
  readonly outcome: AgentOutcome;
  readonly reason?: string | undefined;
  readonly now?: AgentPartView | undefined;
}

/**
 * @hime5 dorvelin.operate-screen.permission
 * @stability experimental
 */
export interface AgentPermission {
  readonly part: AgentPartView;
  readonly action: string;
  readonly value: unknown;
  readonly confirm: string | undefined;
}

/** @internal */
export const isSuccess = ({ outcome }: AgentStepReport): boolean =>
  outcome === "done" || outcome === "adjusted" || outcome === "sent" || outcome === "matched";
