import type { Workers } from "@alchemy.run/cloudflare";
import { Resource as defineResource } from "alchemy";
import { Schema } from "effect";

import type { Entry } from "./map-uploads.ts";

/** @hime5 plover.client-source-maps.type */
const CLIENT_SOURCE_MAPS = "Plover.ClientSourceMaps";

/**
 * @hime5 plover.client-source-maps.website-worker
 * @internal
 */
export interface WebsiteWorker {
  readonly id: string;
  readonly name: string;
  readonly url: string | undefined;
  readonly versionId: string | undefined;
  readonly assets: string | undefined;
}

/** @internal */
export type ClientSourceMapsProps = ClientSourceMapsResource["Props"];

export type ClientSourceMapsResource = defineResource<
  typeof CLIENT_SOURCE_MAPS,
  Readonly<{
    bucketName: string;
    base: string;
    worker: WebsiteWorker;
    props: Workers.WorkerProps<Workers.WorkerBindingProps>;
  }>,
  Readonly<{
    bucketName: string;
    versionId: string | undefined;
    entries: Readonly<Record<string, Entry>>;
  }>
>;

/** @internal */
export const ClientSourceMaps = defineResource<ClientSourceMapsResource>(CLIENT_SOURCE_MAPS);

const taggedError = Schema.TaggedError;

/** @internal */
export class SourceMapsFailure extends taggedError<
  SourceMapsFailure,
  { readonly brand: unique symbol }
>()("SourceMapsFailure", { message: Schema.String }, { identifier: "SourceMapsFailure" }) {}
