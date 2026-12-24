# cloudflare-logs

This workspace reads the run logs of Cloudflare Workers.

`worker-logs` reads the logs of one Worker for a period. `trace-timeline` reads one request across the browser, the Worker and the edge through the SQL API of Workers Observability (`logs.workersLogs` and `logs.traces`), joined by the trace ID of the browser and the Ray IDs it recorded. Only the first span of the edge and of the Worker carries `cloudflare.ray_id`, and the edge and the Worker have separate trace IDs, so it reads those first spans by Ray ID and then every span of their traces. The SQL API compares a JSON attribute only directly, so a query lists the IDs with `OR` rather than `IN`.
