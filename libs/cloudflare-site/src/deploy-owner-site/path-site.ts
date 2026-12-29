import { StaticSite } from "@alchemy.run/cloudflare/Website";
import { website } from "@r_masseater/plover/stack";
import { Effect } from "effect";

import { ownerSiteDefaults } from "./owner-site-defaults.ts";

/** @hime5 cloudflare-site.path-site.zone */
const ZONE = "masseater.dev";

/** @hime5 cloudflare-site.path-site.plover-cpu-ms */
const PLOVER_CPU_MS = 5000;

/** @hime5 cloudflare-site.path-site.plover-worker */
const PLOVER_WORKER = "Web";

const routesUnder = (basePath: string): { pattern: string; zoneName: string }[] => [
  { pattern: `${ZONE}${basePath}*`, zoneName: ZONE },
];

/** @hime5 cloudflare-site.path-site.path-site */
export type PathSite = Readonly<{ basePath: string }> &
  Partial<ReturnType<typeof ownerSiteDefaults>>;

export const pathSite = Effect.fn(function* pathSite({ basePath, ...site }: PathSite) {
  return yield* StaticSite("Site", {
    ...ownerSiteDefaults(),
    ...site,
    logpush: true,
    routes: routesUnder(basePath),
    workersDev: false,
  });
});

/** @stability experimental */
export const ploverPathSite = (
  basePath: string,
  worker: string = PLOVER_WORKER,
): ReturnType<typeof website> =>
  website(worker, {
    base: `${basePath}/`,
    limits: { cpuMs: PLOVER_CPU_MS },
    routes: routesUnder(basePath),
    workersDev: false,
  });
