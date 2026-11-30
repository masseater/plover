import { DocumentLoadInstrumentation } from "@opentelemetry/browser-instrumentation/experimental/document-load";
import { ErrorsInstrumentation } from "@opentelemetry/browser-instrumentation/experimental/errors";
import { FetchInstrumentation } from "@opentelemetry/browser-instrumentation/experimental/fetch";
import { LongAnimationFrameInstrumentation } from "@opentelemetry/browser-instrumentation/experimental/long-animation-frame";
import { NavigationInstrumentation } from "@opentelemetry/browser-instrumentation/experimental/navigation";
import { NavigationTimingInstrumentation } from "@opentelemetry/browser-instrumentation/experimental/navigation-timing";
import { UserActionInstrumentation } from "@opentelemetry/browser-instrumentation/experimental/user-action";
import { WebVitalsInstrumentation } from "@opentelemetry/browser-instrumentation/experimental/web-vitals";
import type { Instrumentation } from "@opentelemetry/browser-sdk";

/** @internal */
export const instrumentations = (ignored: readonly (string | RegExp)[]): Instrumentation[] => [
  new DocumentLoadInstrumentation(),
  new NavigationInstrumentation({ useNavigationApiIfAvailable: true }),
  new NavigationTimingInstrumentation(),
  new UserActionInstrumentation(),
  new WebVitalsInstrumentation(),
  new LongAnimationFrameInstrumentation(),
  new ErrorsInstrumentation(),
  new FetchInstrumentation({ ignoreUrls: [...ignored] }),
];
