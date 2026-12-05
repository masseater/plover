import { SPECULATION_RULES_FILE } from "@r_masseater/masseater-utils/security-headers";

/** @internal */
export type Path = `/${string}`;

/** @internal */
export const rpcPath = (base: Path): Path => `${base}_rpc`;

/** @internal */
export const tracesPath = (base: Path): Path => `${base}_otlp/v1/traces`;

/** @internal */
export const logsPath = (base: Path): Path => `${base}_otlp/v1/logs`;

/** @internal */
export const apiPath = (base: Path): Path => `${base}_api/`;

/** @internal */
export const reportsPath = (base: Path): Path => `${base}_reports`;

/** @internal */
export const speculationRulesPath = (base: Path): Path => `${base}${SPECULATION_RULES_FILE}`;
