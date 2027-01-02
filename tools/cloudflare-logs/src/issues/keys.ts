import {
  exceptionMessage,
  exceptionStacktrace,
  suppressedCount,
} from "@r_masseater/plover/sourcemaps";

/** @hime5 cloudflare-logs.issues.keys */
export const KEYS = {
  id: "$metadata.id",
  type: "$metadata.type",
  origin: "$metadata.origin",
  level: "$metadata.level",
  service: "$metadata.service",
  scriptName: "$workers.scriptName",
  version: "$workers.scriptVersion.id",
  truncated: "$workers.truncated",
  event: "annotations.event",
  hasError: "annotations.hasError",
  route: "annotations.route",
  statusCode: "annotations.statusCode",
  logs: "annotations.logs",
  severity: "annotations.severityNumber",
  body: "annotations.body",
  attributes: "annotations.attributes",
  browserMessage: `annotations.attributes.${exceptionMessage()}`,
  runnerStack: `annotations.${exceptionStacktrace()}`,
  suppressed: `annotations.attributes.${suppressedCount()}`,
} as const;

/** @hime5 cloudflare-logs.issues.logged-values */
export const LOGGED_VALUES = {
  worker: "cf-worker",
  exception: "exception",
  wideEvent: "wide_event",
  httpStatus: "http-status",
  error: "ERROR",
} as const;

export const serviceKey = (): typeof KEYS.service => KEYS.service;

export const routeKey = (): typeof KEYS.route => KEYS.route;

export const isWideEvent = (message: string): boolean => message === LOGGED_VALUES.wideEvent;

/** @hime5 cloudflare-logs.issues.error-severity */
export const ERROR_SEVERITY = 17;

/** @hime5 cloudflare-logs.issues.leaf */
export interface Leaf {
  readonly key: string;
  readonly operation: "eq" | "neq" | "gte" | "exists" | "includes";
  readonly type: "string" | "number" | "boolean";
  readonly value?: string | number | boolean;
}

/** @hime5 cloudflare-logs.issues.group */
export interface Group {
  readonly kind: "group";
  readonly filterCombination: "and" | "or";
  readonly filters: readonly Filter[];
}

/** @hime5 cloudflare-logs.issues.filter */
export type Filter = Leaf | Group;

const eq = (key: string, value: string): Leaf => ({ key, operation: "eq", type: "string", value });

const isTrue = (key: string): Leaf => ({ key, operation: "eq", type: "boolean", value: true });

const exists = (key: string): Leaf => ({ key, operation: "exists", type: "string" });

const all = (...filters: readonly Filter[]): Group => ({
  kind: "group",
  filterCombination: "and",
  filters,
});

const any = (...filters: readonly Filter[]): Group => ({
  kind: "group",
  filterCombination: "or",
  filters,
});

/** @hime5 cloudflare-logs.issues.branches */
export const BRANCHES = {
  wide: all(
    eq(KEYS.type, LOGGED_VALUES.worker),
    eq(KEYS.event, LOGGED_VALUES.wideEvent),
    isTrue(KEYS.hasError),
  ),
  browser: all(
    eq(KEYS.type, LOGGED_VALUES.worker),
    any(
      { key: KEYS.severity, operation: "gte", type: "number", value: ERROR_SEVERITY },
      exists(KEYS.browserMessage),
    ),
  ),
  exception: all(eq(KEYS.type, LOGGED_VALUES.exception), {
    key: KEYS.origin,
    operation: "neq",
    type: "string",
    value: LOGGED_VALUES.httpStatus,
  }),
  runner: all(
    eq(KEYS.type, LOGGED_VALUES.worker),
    eq(KEYS.level, LOGGED_VALUES.error),
    exists(KEYS.runnerStack),
  ),
  suppressed: all(eq(KEYS.type, LOGGED_VALUES.worker), exists(KEYS.suppressed)),
} as const;

export type Branch = keyof typeof BRANCHES;

export const issuesFilters = (service: string): readonly Filter[] => [
  { key: KEYS.service, operation: "includes", type: "string", value: service },
  any(BRANCHES.wide, BRANCHES.browser, BRANCHES.exception, BRANCHES.runner, BRANCHES.suppressed),
];

export const exceptionFilters = (service: string): readonly Filter[] => [
  { key: KEYS.service, operation: "includes", type: "string", value: service },
  eq(KEYS.type, LOGGED_VALUES.exception),
];
