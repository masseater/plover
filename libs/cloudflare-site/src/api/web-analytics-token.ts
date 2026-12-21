import type { WebAnalyticsTokenEnv } from "./account-readers.ts";

/** @hime5 cloudflare-site.web-analytics-token.worker */
const worker = {
  fetch: (_request: Request, env: WebAnalyticsTokenEnv): Response =>
    new Response(env.WEB_ANALYTICS_TOKEN, { headers: { "cache-control": "no-store" } }),
};

export default worker;
