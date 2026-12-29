# @r_masseater/workers-tracing

The `workers-traces` command reads the spans that Cloudflare Workers recorded back through the Workers Observability API (`otel` dataset, `view: "events"`). It prints one finding for each span you expect that is missing, and exits with 1, so CI can check after a deploy that tracing still works.

It requires Node.js 26.13.1 or later and a Cloudflare API token that can read Workers Observability.

```sh
vp add -D @r_masseater/workers-tracing effect @effect/platform-node-shared @effect/sql-sqlite-node @r_masseater/node-repo @r_masseater/quinvaro string-width
workers-traces --request https://app.example.com/ --expect "GET /" --expect invite.load --wait 60
```

When `--request` is used, `workers-traces` also searches the `cloudflare-workers` dataset of Workers Logs for the marked request. It attaches both a query marker and the `x-trace-verify` header so Workers running In-Isolate Tail Sampling with `head_sampling_rate < 1` force-flush their verification trace. The library that records the spans is `@r_masseater/workers-otel/workers-tracing`.

The package ships the agent skill `check-spans-after-deploy`, which sets up this check in CI. Add `permissions: { "@r_masseater/workers-tracing": { skills: true } }` to `pnpm-workspace.yaml` and `vp install` links it into the skill directories of your agents.

## Core Concepts

- **Expected span**: a span name you give with `--expect`. A missing one is a finding.
- **Verification request**: a marked request whose trace is kept even when sampling would drop it.

## License

[MIT](LICENSE)
