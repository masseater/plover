---
name: read-config-and-secrets
description: >
  Use when server code in a plover app reads configuration or a secret, such as an API key, a
  public setting that differs by stage, or a token shared by several apps: Effect Config in the
  stack, the website env, Redacted values in server code, and the shared secrets store.
metadata:
  purpose: >
    Let an AI give server code a typed setting or secret with the official Effect Config and
    Alchemy binding, and keep it out of the browser bundle and the logs.
  type: core
  library: "@masseater.dev/plover"
  library_version: "0.0.0"
requires:
  - declare-plover-stack
sources:
  - "masseater/masseater.dev:apps/kikite/alchemy.run.ts"
---

# read-config-and-secrets

A setting is read in the stack with `effect/Config`, and Alchemy binds it to the Worker as a secret. plover adds no config API. The value comes from the environment of whoever runs the deploy, so it differs by stage and by profile without any code.

## Bind it in the stack

Put the `Config` on the `env` of the website. Alchemy resolves it at deploy time and binds it as `secret_text`, whichever `Config` constructor is used.

```ts no-check
import { Config } from "effect";

const web = Website.Vite("Web", {
  env: {
    OPENROUTER_API_KEY: Config.Redacted("OPENROUTER_API_KEY"),
    SITE_NAME: Config.String("SITE_NAME"),
  },
});
```

## Read it in server code

At run time the Worker receives the resolved string. Wrap a secret in `Redacted` as soon as it is read, so it prints as `<redacted>` in logs, errors and spans.

```ts no-check
import { Redacted } from "effect";

import { env } from "#/shared/env/index.server.ts";

const apiKey = Redacted.make(env.OPENROUTER_API_KEY);
```

Unwrap it with `Redacted.value` only where it is handed to a client.

## Share a secret between apps

A secret that several apps need lives once in the Cloudflare Secrets Store. Reference it by name from each stack instead of copying the value.

```ts no-check
const TOKEN = yield * SecretsStore.Secret.ref("CiClaudeCodeOauthToken", broker);
```

## Rules

- Keep keys and tokens only in `*.server.ts` files and in bindings. A shared declaration module is part of the browser bundle.
- Never put a secret in a typed error, a span attribute or a log line.
- Never write a secret in the repository. The deploy reads it from the environment or from the secrets store.
- A value with a default is never bound, so keep the default deterministic.

## Common mistakes

### HIGH: Printing a secret as a plain string

A `string` secret appears in traces and logs. Wrap it in `Redacted` at the point where it is read.

### HIGH: Reading a secret in a shared module

The browser build includes shared modules. Read it in a `*.server.ts` file.
