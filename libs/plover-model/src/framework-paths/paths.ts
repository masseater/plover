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
export { speculationRulesPath } from "@r_masseater/workers-otel/security-headers";

/** @internal */
export const authPath = (base: Path): Path => `${base}_auth`;

/** @internal */
export const probePath = (base: Path): Path => `${base}_plover/probe`;

/**
 * @hime5 plover.paths.prerender-header
 * @internal
 */
export const PRERENDER_HEADER = "x-plover-prerender";

/**
 * @hime5 plover.paths.prerender-host
 * @internal
 */
export const PRERENDER_HOST = "127.0.0.1";

/** @internal */
export const prerenderPath = <Base extends string>(base: Base): `${Base}_prerender` =>
  `${base}_prerender`;
