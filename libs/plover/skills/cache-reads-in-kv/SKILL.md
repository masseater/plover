---
name: cache-reads-in-kv
description: >
  Not implemented yet. Use when an expensive read in a plover app must be cached and dropped when
  the data changes, with the Cache service backed by KV and a memory layer in front.
metadata:
  purpose: >
    Let an AI cache an expensive read with one call and drop it when the data changes.
  type: core
  library: "@masseater.dev/plover"
  library_version: "0.0.0"
requires:
  - write-server-code
---

# cache-reads-in-kv

> Not implemented yet. This page is the target interface that the owner agreed on. The code below is the shape an app will write once plover supports it. Do not use it in an app until this note is gone.

```ts no-check
const page = yield * Cache.get(["page", slug], { ttl: "10 minutes" }, renderPage(slug));
yield * Cache.invalidate(["page", slug]);
```

The key is a list, and the third argument computes the value on a miss. The store is `effect/persistence` `PersistedCache` over KV, with an in-isolate memory layer in front. Every KV call is a span.

## The promise

An AI that has this skill can cache an expensive read with one call and drop it when the data changes.
