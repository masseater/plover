import { Array as Arr, Option, String as Str, pipe } from "effect";
import type { UserConfig } from "vite-plus";

type Tasks = NonNullable<NonNullable<UserConfig["run"]>["tasks"]>;

/** @hime5 cloudflare-site.run-tasks.alchemy-tasks */
const ALCHEMY_TASKS = {
  dev: { command: "alchemy dev", cache: false },
  deploy: { command: "alchemy deploy", cache: false },
  destroy: { command: "alchemy destroy", cache: false },
} satisfies Tasks;

export const alchemyTasks = (): typeof ALCHEMY_TASKS => ALCHEMY_TASKS;

/** @hime5 cloudflare-site.run-tasks.stage */
export type Stage = "prod" | "production";

const configFlag = (config: Option.Option<string>): string =>
  Option.match(config, { onNone: () => "", onSome: (file) => ` --config ${file}` });

export const deployTo = (
  stage: Stage,
  config: Option.Option<string> = Option.none(),
): { command: string; cache: false } => ({
  command: `alchemy deploy${configFlag(config)} --stage ${stage} --yes`,
  cache: false,
});

/** @hime5 cloudflare-site.run-tasks.d1-tasks */
const D1_TASKS = {
  "db:generate": "drizzle-kit generate",
  "db:check": [
    "drizzle-kit check",
    `drizzle-kit generate --explain --output json | grep -q '"status":"no_changes"'`,
  ],
} satisfies Tasks;

export const d1Tasks = (): typeof D1_TASKS => D1_TASKS;

/** @hime5 cloudflare-site.run-tasks.unauthenticated */
const UNAUTHENTICATED = 401;

/** @hime5 cloudflare-site.run-tasks.retries */
const RETRIES = 5;

/** @hime5 cloudflare-site.run-tasks.retry-delay-seconds */
const RETRY_DELAY_SECONDS = 5;

/** @hime5 cloudflare-site.run-tasks.connect-timeout-seconds */
const CONNECT_TIMEOUT_SECONDS = 10;

/** @hime5 cloudflare-site.run-tasks.attempt-timeout-seconds */
const ATTEMPT_TIMEOUT_SECONDS = 30;

/** @hime5 cloudflare-site.run-tasks.total-timeout-seconds */
const TOTAL_TIMEOUT_SECONDS = 180;

/** @hime5 cloudflare-site.run-tasks.page-attempts */
const PAGE_ATTEMPTS = TOTAL_TIMEOUT_SECONDS / RETRY_DELAY_SECONDS;

/** @hime5 cloudflare-site.run-tasks.patient-curl */
const PATIENT_CURL = `curl --silent --show-error --retry ${RETRIES} --retry-delay ${RETRY_DELAY_SECONDS} --retry-all-errors --retry-max-time ${TOTAL_TIMEOUT_SECONDS} --connect-timeout ${CONNECT_TIMEOUT_SECONDS} --max-time ${ATTEMPT_TIMEOUT_SECONDS}`;

const shellWord = (value: string): string =>
  `'${pipe(value, Str.replaceAll("'", String.raw`'\''`))}'`;

export const rejectsUnauthenticated = (mcpUrl: string): string =>
  `test "$(${PATIENT_CURL} --output /dev/null --write-out '%{http_code}' --request POST --header 'content-type: application/json' --data '{}' ${shellWord(mcpUrl)})" = ${UNAUTHENTICATED}`;

/** @hime5 cloudflare-site.run-tasks.one-curl */
const ONE_CURL = `curl --silent --show-error --fail --connect-timeout ${CONNECT_TIMEOUT_SECONDS} --max-time ${ATTEMPT_TIMEOUT_SECONDS}`;

/** @hime5 cloudflare-site.run-tasks.as-browser */
const AS_BROWSER = "--header 'Sec-Fetch-Mode: navigate' --header 'Sec-Fetch-Dest: document'";

export const servesPage = ({ url, marker }: Readonly<{ url: string; marker: string }>): string =>
  `for attempt in $(seq ${PAGE_ATTEMPTS}); do ${ONE_CURL} ${AS_BROWSER} ${shellWord(url)} | grep --count --fixed-strings -- ${shellWord(marker)} > /dev/null && break; sleep ${RETRY_DELAY_SECONDS}; false; done`;

export const checkedBy = (
  checks: readonly [string, ...string[]],
): {
  command: string;
  cache: false;
} => ({ command: Arr.join(checks, " && "), cache: false });

export const deployCheckedBy = ({
  stage,
  config = Option.none(),
  checks,
}: Readonly<{
  stage: Stage;
  config?: Option.Option<string>;
  checks: readonly [string, ...string[]];
}>): {
  command: string;
  cache: false;
} => ({
  command: `${deployTo(stage, config).command}; deployed=$?; ${checkedBy(checks).command} && exit $deployed`,
  cache: false,
});
