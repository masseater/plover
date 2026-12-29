---
type: llm
focus: trace
---

The starting config is `LAPSE_CONFIGS.start` in [the task check](github:masseater/plover/libs/workers-otel/src/skill-tasks-telemetry.boundary.test.ts), with the test task `vp test run`.

The check resolves each config with Vite's `resolveConfig` while the variable is set and grades three facts: Vitest's OpenTelemetry support is enabled, the `test` task still has its command, and the task passes every `OTEL_*` variable through. `LAPSE_CONFIGS.correct` passes all three; `pluginOnly` (`lapse()` without `withOtelEnv`) and `withoutTask` (`withOtelEnv` on a config with no `test` task), the mistakes the skill warns about, fail at least one. To grade another attempt, add its config to `LAPSE_CONFIGS` and a case that expects all three facts to be true.
