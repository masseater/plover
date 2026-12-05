import { ConsoleInstrumentation } from "@opentelemetry/browser-instrumentation/experimental/console";
import { ErrorsInstrumentation } from "@opentelemetry/browser-instrumentation/experimental/errors";
import { FetchInstrumentation } from "@opentelemetry/browser-instrumentation/experimental/fetch";
import { LongAnimationFrameInstrumentation } from "@opentelemetry/browser-instrumentation/experimental/long-animation-frame";
import { UserActionInstrumentation } from "@opentelemetry/browser-instrumentation/experimental/user-action";
import type { Instrumentation } from "@opentelemetry/browser-sdk";

import { pageLifecycle } from "#/features/hydrate-page/model/page-lifecycle.ts";

import { pageLoad } from "./page-load.ts";

/** @internal */
export const instrumentations = (
  exported: readonly (string | RegExp)[],
  ignored: readonly (string | RegExp)[],
): Instrumentation[] => [
  ...pageLoad(exported),
  new UserActionInstrumentation(),
  new LongAnimationFrameInstrumentation(),
  new ConsoleInstrumentation(),
  new ErrorsInstrumentation(),
  pageLifecycle(),
  new FetchInstrumentation({ ignoreUrls: [...exported, ...ignored] }),
];
