---
name: store-files-in-r2
description: >
  Use when a plover app must store files in R2 or accept a file from the browser: a Japan bucket in
  the stack, reading and writing through the bucket binding in server code, presigned URLs for
  direct browser uploads and downloads, public hosts, and lifecycle rules that expire objects.
---

# store-files-in-r2

This skill exists to let an AI store and serve files with the official Alchemy R2 API, and let the browser upload without sending the bytes through the Worker.

R2 stores objects under keys with no egress fees. plover adds no storage type. Declare a bucket in the stack, bind it to the website, and use the native R2 binding in server code.

## 前提

- <skill:@r_masseater/plover-skills#declare-plover-stack>

## Declare the bucket

Use the Japan helper so the bucket sits in Japan, and add it to the website's `env`.

```ts no-check
const UPLOADS =
  yield *
  japanBucket("Uploads", {
    name: `${PREFIX}uploads`,
    lifecycleRules: Option.none(),
  });
```

A bucket is private. Serve it publicly only through a host on your zone, with `domains`, so reads are cached at the edge. A site that serves a bucket publicly uses the account helper for public site buckets, which also tags the Worker as public.

## Read and write in server code

```ts no-check
import { Effect } from "effect";

import { env } from "#/env/index.server.ts";

export const save = (key: string, body: Uint8Array) =>
  Effect.tryPromise(() => env.UPLOADS.put(key, body)).pipe(Effect.orDie);

export const read = (key: string) =>
  Effect.tryPromise(async () => (await env.UPLOADS.get(key))?.text() ?? null).pipe(Effect.orDie);
```

A missing key reads as `null`. Keys may contain slashes, and listing by a prefix makes them behave like folders.

## Let the browser upload directly

A command that receives file bytes holds them in memory and pays for the request. Hand the browser a presigned URL instead. A Worker that binds `Cloudflare.R2.PresignPutObject(Uploads)` mints it, and the browser sends a `PUT` straight to R2.

```ts no-check
const presignPut = yield * Cloudflare.R2.PresignPutObject(Uploads);
const url = yield * presignPut({ key: `avatars/${userId}.png`, expiresIn: 600 });
```

A command returns the URL and the key. Another command records the key after the upload finishes. Use `PresignGetObject` for a private download in the same way.

## Check the bytes before storing them

The type a browser claims proves nothing. Pass bytes that reach the Worker through `verifyUpload({ accept, maxBytes })` from `@r_masseater/plover/security` and store only the `VerifiedUpload` it returns. It fails with `UploadRefused` when the bytes exceed `maxBytes` or do not begin with the signature of an accepted type. Check a direct upload the same way by reading its first bytes from R2 before recording its key.

## Expire objects

Lifecycle rules delete objects, or move them to cheaper storage, once they reach an age. Pass them to the Japan helper.

```ts no-check
lifecycleRules: Option.some([
  { id: "expire-tmp", prefix: "tmp/", deleteObjectsTransition: { condition: { type: "Age", maxAge: 86400 } } },
]),
```

## Rules

- Keep every bucket in Japan.
- Put a user's uploads under a key that contains the user, and check the key in server code before signing it.
- R2 operations beyond the included amount are pay-as-you-go. Estimate the volume first.

## Common mistakes

### HIGH: Streaming an upload through a command

Presign the URL and let the browser upload directly.

### HIGH: Signing a key the caller chose

Build the key on the server from the user's identity.

This skill describes [`infra/cloudflare-account/AGENTS.md`](https://github.com/masseater/masseater.dev/blob/74a5ed875108405b010fa2ba365c75d3d11cba91/infra/cloudflare-account/AGENTS.md) and [`libs/plover-worker/src/security/upload.ts`](../../../plover-worker/src/security/upload.ts).
