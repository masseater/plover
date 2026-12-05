import type { RemoteService } from "#/shared/lib/remote.ts";
import type { Remote } from "#/shared/model/index.ts";

/** @internal */
export const services: readonly RemoteService<Remote, unknown, unknown>[] = [];

/** @internal */
export const base: `/${string}` = "/";

/** @internal */
export const service = "plover";

/** @internal */
export const devTelemetry: readonly string[] = [];
