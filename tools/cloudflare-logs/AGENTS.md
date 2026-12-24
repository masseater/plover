# cloudflare-logs

This workspace reads the run logs of Cloudflare Workers.

`worker-logs` reads the logs of one Worker for a period. `trace-timeline` reads one request across the browser, the Worker and the edge through the SQL API of Workers Observability (`logs.workersLogs` and `logs.traces`), joined by the trace ID of the browser and the Ray IDs it recorded. The SQL API compares a JSON attribute only directly, so a query lists the IDs with `OR` rather than `IN`.
