import { DocumentLoadInstrumentation } from "@opentelemetry/browser-instrumentation/experimental/document-load";
import { ElementTimingInstrumentation } from "@opentelemetry/browser-instrumentation/experimental/element-timing";
import { NavigationInstrumentation } from "@opentelemetry/browser-instrumentation/experimental/navigation";
import { NavigationTimingInstrumentation } from "@opentelemetry/browser-instrumentation/experimental/navigation-timing";
import { ResourceTimingInstrumentation } from "@opentelemetry/browser-instrumentation/experimental/resource-timing";
import { WebVitalsInstrumentation } from "@opentelemetry/browser-instrumentation/experimental/web-vitals";
import type { Instrumentation } from "@opentelemetry/browser-sdk";

/** @internal */
export const pageLoad = (exported: readonly (string | RegExp)[]): Instrumentation[] => [
  new DocumentLoadInstrumentation(),
  new NavigationInstrumentation({ useNavigationApiIfAvailable: true }),
  new NavigationTimingInstrumentation(),
  new ResourceTimingInstrumentation({ ignoreUrls: [...exported] }),
  new ElementTimingInstrumentation(),
  new WebVitalsInstrumentation({ includeRawAttribution: true, reportSoftNavs: true }),
];
