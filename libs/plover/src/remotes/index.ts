import type { Remote } from "#/model/index.ts";
import type { RemoteService } from "#/remote.ts";

/** @internal */
export const services: readonly RemoteService<Remote, unknown, unknown>[] = [];

/** @internal */
export const base: `/${string}` = "/";

/** @internal */
export const service = "plover";

/** @internal */
export const devTelemetry: readonly string[] = [];
