import { Resource as defineResource } from "alchemy";
import type { Redacted } from "effect";

/** @hime5 cloudflare-site.bucket-object.bucket-object */
const BUCKET_OBJECT = "MasseaterDev.BucketObject";

export type BucketObjectResource = defineResource<
  typeof BUCKET_OBJECT,
  Readonly<{ bucketName: string; key: string; value: Redacted.Redacted }>,
  Readonly<{ accountId: string; bucketName: string; key: string }>
>;

export const BucketObject = defineResource<BucketObjectResource>(BUCKET_OBJECT);
