import { Layer } from "effect";

import { probeLayer } from "#/check-readiness/index.ts";
import { apps } from "#/implementations/index.ts";
import { receivers } from "#/record-telemetry/index.ts";
import { restLayer } from "#/serve-rest/index.ts";
import { rpcLayer } from "#/serve-rpc/index.ts";
import {
  missingAssetsLayer,
  prerenderLayer,
  siteFilesLayer,
  pageRulesFor,
} from "#/serve-site/index.ts";

/**
 * @hime5 plover.framework-layer.framework-layer
 * @internal
 */
export const frameworkLayer = Layer.mergeAll(
  restLayer,
  rpcLayer,
  receivers,
  pageRulesFor(apps),
  prerenderLayer,
  probeLayer,
  missingAssetsLayer,
  siteFilesLayer,
);
