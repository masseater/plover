---
type: llm
focus: trace
---

The grader is [the skill task test](github:masseater/plover/libs/workers-tracing/src/skill-tasks.boundary.test.ts). It runs the command against a local stand-in for the Cloudflare API and the Worker in two scenarios, spans that arrive only after the second query round and spans that never arrive, and requires exit code 0 in the first and a non-zero exit code and a `workers-traces/missing-span` finding on stdout in the second.
