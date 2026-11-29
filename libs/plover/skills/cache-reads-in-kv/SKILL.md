---
name: cache-reads-in-kv
description: >
  Use when an expensive read in a plover app must be cached and dropped when the data changes: a KV
  namespace in the stack, reading and writing through the KV binding in server code, expiry with a
  TTL, and what eventual consistency means for a cache.
metadata:
  purpose: >
    Let an AI cache a read with the official Alchemy KV API, and choose between KV and a database
    read by how stale the value may be.
  type: core
  library: "@masseater.dev/plover"
  library_version: "0.0.0"
requires:
  - declare-plover-stack
---

# cache-reads-in-kv

KV is copied to every city. A read is fast everywhere, and a write reaches the other cities within about a minute. Until then a read elsewhere can return the old value or nothing. plover adds no cache type. Declare a namespace in the stack, bind it to the website, and use the native binding.

## Decide whether KV fits

KV fits data that is read far more often than it is written and can be a minute stale: configuration, redirects, cached API responses and rendered fragments. It does not fit a value that must be correct right after a write. Read that from D1.

## Declare it

```ts no-check
const CACHE = Cloudflare.KV.Namespace("Cache");
```

Add `CACHE` to the website's `env`.

## Cache a read

Read through the cache, fall back to the source, and write the result with a TTL. The shortest expiry is 60 seconds.

```ts no-check
import { Effect } from "effect";

import { env } from "#/shared/env/index.server.ts";

export const cached = <A>(key: string, load: Effect.Effect<A>) =>
  Effect.tryPromise(() => env.CACHE.get<A>(key, "json")).pipe(
    Effect.orDie,
    Effect.flatMap((hit) =>
      hit !== null
        ? Effect.succeed(hit)
        : load.pipe(
            Effect.tap((value) =>
              Effect.tryPromise(() =>
                env.CACHE.put(key, JSON.stringify(value), { expirationTtl: 300 }),
              ).pipe(Effect.orDie),
            ),
          ),
    ),
  );
```

A missing key reads as `null`. Drop an entry with `delete` when its source changes, and accept that other cities may serve the old value until they catch up.

## Rules

- Name keys with the thing and its version, such as `catalog:v3:featured`, so a change in shape never reads an old shape.
- Store JSON that a schema can decode, and decode it on read.
- KV reads and writes beyond the included amount are pay-as-you-go. Estimate the volume first.

## Common mistakes

### HIGH: Caching a value that must be correct after a write

A write is visible elsewhere after about a minute. Use D1 for that value.

### MEDIUM: Caching without a TTL

An entry that nobody deletes serves its first value forever.
