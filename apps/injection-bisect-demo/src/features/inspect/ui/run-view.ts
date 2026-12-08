import type { HtmlElement } from "@masseater.dev/effect-ui";
import { Option, pipe } from "effect";
import type { Html } from "effect/ui/html";

import type { InspectMsg, RunState } from "#/features/inspect/model/inspect-model.ts";
import { traceOf } from "#/shared/inspection/index.ts";

import { EventLog } from "./event-log.ts";
import { RunSummary } from "./run-summary.ts";
import { TraceView } from "./trace-view.ts";

const runSection = ({
  html,
  run,
}: Readonly<{ html: Html.H<InspectMsg>; run: RunState }>): HtmlElement<InspectMsg, "section"> => {
  const trace = traceOf(run.events);
  return html.section
    .class("flex min-w-0 flex-col gap-8 lg:sticky lg:top-0 lg:max-h-dvh lg:overflow-y-auto lg:py-4")
    .children(
      RunSummary({ html, text: run.text, model: run.model, format: run.format, trace }),
      TraceView({ html, text: run.text, trace }),
      EventLog({ html, events: run.events }),
    );
};

/** @stability experimental */
export const RunView = ({
  html,
  run,
}: Readonly<{
  html: Html.H<InspectMsg>;
  run: Option.Option<RunState>;
}>): readonly HtmlElement<InspectMsg, "section">[] =>
  pipe(
    run,
    Option.map((started) => runSection({ html, run: started })),
    Option.toArray,
  );
