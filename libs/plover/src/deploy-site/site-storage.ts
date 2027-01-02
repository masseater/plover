import { fileURLToPath } from "node:url";

import type { Providers } from "@alchemy.run/cloudflare";
import { RemovalPolicy } from "alchemy";
import type { Effect } from "effect";

import { PACKAGE_URL } from "#/node-files/index.ts";

import { Bucket, Database } from "./alchemy-resources.ts";

/** @hime5 plover.site-storage.location */
const LOCATION = "apac";

/** @internal */
export const sourceMapsBucket = (id: string): Effect.Effect<Bucket, never, Providers> =>
  Bucket(`${id}SourceMaps`, { locationHint: LOCATION }).pipe(RemovalPolicy.protect());

/** @internal */
export const stateDatabase = (id: string): Effect.Effect<Database, never, Providers> =>
  Database(`${id}State`, {
    primaryLocationHint: LOCATION,
    migrations: fileURLToPath(new URL("./migrations/state", PACKAGE_URL)),
  }).pipe(RemovalPolicy.protect());
