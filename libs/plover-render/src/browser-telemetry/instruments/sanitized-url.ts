import { String as Str, pipe } from "effect";

/** @hime5 plover.sanitized-url.redacted */
const REDACTED = "REDACTED";

/** @hime5 plover.sanitized-url.sensitive */
const SENSITIVE = [
  "password",
  "passwd",
  "secret",
  "api_key",
  "apikey",
  "auth",
  "authorization",
  "token",
  "access_token",
  "refresh_token",
  "jwt",
  "session",
  "sessionid",
  "key",
  "private_key",
  "client_secret",
  "client_id",
  "signature",
  "hash",
  "X-Amz-Signature",
  "X-Amz-Credential",
  "X-Amz-Security-Token",
  "sig",
  "X-Goog-Signature",
];

/** @hime5 plover.sanitized-url.script-invokers */
const SCRIPT_INVOKERS: ReadonlySet<unknown> = new Set(["classic-script", "module-script"]);

/** @hime5 plover.sanitized-url.source-attribute */
const SOURCE_ATTRIBUTE = /\[src=(?:"[^"]*"|'[^']*'|[^\]]*)\]/giu;

/** @internal */
export const sanitizedUrl = (text: string): string => {
  if (!URL.canParse(text)) {
    return text;
  }
  const url = new URL(text);
  if (url.username !== "" || url.password !== "") {
    url.username = REDACTED;
    url.password = REDACTED;
  }
  for (const name of SENSITIVE) {
    if (url.searchParams.has(name)) {
      url.searchParams.set(name, REDACTED);
    }
  }
  return url.href;
};

/** @internal */
export const sanitizedInvoker = (invoker: string, invokerType: unknown): string => {
  if (SCRIPT_INVOKERS.has(invokerType)) {
    return sanitizedUrl(invoker);
  }
  return pipe(invoker, Str.replaceAll(SOURCE_ATTRIBUTE, ""));
};
