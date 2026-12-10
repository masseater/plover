import { Layer } from "effect";

import { apps } from "#/implementations/index.ts";

import { missingAssetsLayer } from "./missing-assets.ts";
import { pageSecurityFor } from "./page-security.ts";
import { prerenderLayer } from "./prerender-route.ts";
import { restLayer } from "./rest-layer.ts";
import { rpcLayer } from "./rpc-layer.ts";
import { siteFilesLayer } from "./site-files.ts";
import { speculationRulesFor } from "./speculation-rules.ts";
import { telemetryLayer } from "./telemetry.ts";

/**
 * @hime5 plover.framework-layer.framework-layer
 * @internal
 */
export const frameworkLayer = Layer.mergeAll(
  restLayer,
  rpcLayer,
  telemetryLayer,
  pageSecurityFor(apps),
  speculationRulesFor(apps),
  prerenderLayer,
  missingAssetsLayer,
  siteFilesLayer,
);
