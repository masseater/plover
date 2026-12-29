# cloudflare-logs

This workspace reads the run logs of Cloudflare Workers.

`worker-logs` reads the logs of one Worker for a period. It takes these settings from the environment:

- `SERVICE`: a part of the Worker's name.
- `MINUTES`, or `FROM_MS` and `TO_MS` in Unix milliseconds: the period.
- `NEEDLE`: prints only the logs that contain this text.
- `LIMIT`: how many logs to print, 500 by default. The output says when it was cut.

Workers Observability keeps seven days. Older logs come from the archive in R2, which Logpush writes from the settings in masseater.dev: `failures` holds every request that failed and `sample` a share of all requests, so a failed request can be in both and is printed once.

`trace-timeline` reads the request of `TRACE_ID` or `RAY_ID` in the last `MINUTES` (a day by default) across the browser, the Worker and the edge through the SQL API of Workers Observability (`logs.workersLogs` and `logs.traces`), joined by the trace ID of the browser and the Ray IDs it recorded. Only the first span of the edge and of the Worker carries `cloudflare.ray_id`, and the edge and the Worker have separate trace IDs, so it reads those first spans by Ray ID and then every span of their traces. The SQL API compares a JSON attribute only directly, so a query lists the IDs with `OR` rather than `IN`.
