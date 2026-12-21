import type { Remote } from "@r_masseater/plover-model/model/index.ts";
import type { RemoteService } from "@r_masseater/plover-model/remote.ts";

/**
 * @hime5 plover.remotes.services
 * @internal
 */
export const services: readonly RemoteService<Remote, unknown, unknown>[] = [];

/**
 * @hime5 plover.remotes.base
 * @internal
 */
export const base: `/${string}` = "/";

/**
 * @hime5 plover.remotes.service
 * @internal
 */
export const service = "plover";

/**
 * @hime5 plover.remotes.dev-telemetry
 * @internal
 */
export const devTelemetry: readonly string[] = [];
