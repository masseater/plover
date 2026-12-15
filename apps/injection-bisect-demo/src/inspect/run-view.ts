import type { HtmlElement } from "@masseater.dev/plover/ui";
import { Stack } from "@masseater.dev/plover/ui";
import { Option, pipe } from "effect";
import type { Html } from "effect/ui/html";

import type { InspectMsg, RunState } from "#/inspect/inspect-model.ts";
import { traceOf } from "#/inspection/index.ts";

import { EventLog } from "./event-log.ts";
import { RunSummary } from "./run-summary.ts";
import { TraceView } from "./trace-view.ts";

const runSection = ({
  html,
  run,
}: Readonly<{ html: Html.H<InspectMsg>; run: RunState }>): HtmlElement<InspectMsg, "section"> => {
  const trace = traceOf(run.events);
  return Stack(html.section, { gap: "xl" }).children(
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
