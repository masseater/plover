import { SPECULATION_RULES_FILE } from "@r_masseater/workers-otel/security-headers";

/**
 * @hime5 plover.paths.path
 * @internal
 */
export type Path = `/${string}`;

/** @internal */
export const rpcPath = (base: Path): Path => `${base}_rpc`;

/** @internal */
export const tracesPath = (base: Path): Path => `${base}_otlp/v1/traces`;

/** @internal */
export const logsPath = (base: Path): Path => `${base}_otlp/v1/logs`;

/** @internal */
export const metricsPath = (base: Path): Path => `${base}_otlp/v1/metrics`;

/** @internal */
export const apiPath = (base: Path): Path => `${base}_api/`;

/** @internal */
export const reportsPath = (base: Path): Path => `${base}_reports`;

/** @internal */
export const speculationRulesPath = (base: Path): Path => `${base}${SPECULATION_RULES_FILE}`;

/** @internal */
export const authPath = (base: Path): Path => `${base}_auth`;

/** @internal */
export const probePath = (base: Path): Path => `${base}_plover/probe`;
