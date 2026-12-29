import { LogsRequest, logCount, logLogsRequest, logsRequestOf } from "#/log/index.ts";
import { receiver } from "#/receive-browser/index.ts";
import type { BrowserOptions } from "#/receive-browser/index.ts";

export const browserLogs: (options: BrowserOptions) => (request: Request) => Promise<Response> =
  receiver({
    name: "logs",
    payload: LogsRequest,
    of: logsRequestOf,
    count: logCount,
    record: logLogsRequest,
  });
