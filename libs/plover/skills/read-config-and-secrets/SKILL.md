---
name: read-config-and-secrets
description: >
  Not implemented yet. Use when server code in a plover app reads configuration or a secret, such
  as an API key, through Effect Config, and when a missing value must fail at startup with the
  key's name.
metadata:
  purpose: >
    Let an AI read settings and secrets in server code with the official Effect Config API, with no
    access to the Worker's env.
  type: core
  library: "@masseater.dev/plover"
  library_version: "0.0.0"
requires:
  - declare-plover-stack
---

# read-config-and-secrets

> Not implemented yet. This page is the target interface that the owner agreed on. The code below is the shape an app will write once plover supports it. Do not use it in an app until this note is gone.

Server code reads a value with Effect's `Config`. It never reads `env`.

```ts no-check
const key = yield * Config.redacted("OPENROUTER_API_KEY");
```

plover installs the Worker's env as the `ConfigProvider`. Secrets are named once, in the stack declaration. A `Config` read that has no value fails at startup with the key's name, not at its first use.

Use `Config.redacted` for every secret, so the value never appears in a log or a span.

Secrets are never written in a file of the repository. They are held in Cloudflare and GitHub.
