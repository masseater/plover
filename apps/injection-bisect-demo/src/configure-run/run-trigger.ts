import { ApiKeyInput, Button } from "@masseater.dev/effect-ui";
import { Redacted, Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { messages } from "#/config/index.ts";

/** @hime5 injection-bisect-demo.run-trigger.no-key */
const NO_KEY = "";

/** @hime5 injection-bisect-demo.run-trigger.run-trigger-message */
const RunTriggerMessage = UiSchema.TaggedEnum({
  ChangedApiKey: { apiKey: Schema.Redacted(Schema.String) },
  Pressed: {},
});

/**
 * @hime5 injection-bisect-demo.run-trigger.run-trigger-events
 * @stability experimental
 */
export const RunTriggerEvents = UiSchema.TaggedEnum({
  Submitted: { apiKey: Schema.Redacted(Schema.String) },
});

const hasKey = (apiKey: Redacted.Redacted): boolean => Redacted.value(apiKey) !== NO_KEY;

/** @stability experimental */
export const RunTrigger = Html.component({
  name: "RunTrigger",
  props: Schema.Struct({ ready: Schema.Boolean }),
  model: Schema.Struct({ apiKey: Schema.Redacted(Schema.String) }),
  message: RunTriggerMessage,
  events: RunTriggerEvents,
}).make({
  init: () => ({ apiKey: Redacted.make(NO_KEY) }),
  update: {
    ChangedApiKey: (step, { apiKey }) => step.set({ apiKey }),
    Pressed: (step) => {
      if (!step.props.ready || !hasKey(step.model.apiKey)) {
        return step.model;
      }
      return step.emit(RunTriggerEvents.Submitted({ apiKey: step.model.apiKey }));
    },
  },
  view: (html, model) => {
    const label = messages.text("apiKey");
    return html.div.class("contents").children(
      html.div.class("flex-1").children(
        ApiKeyInput({
          html,
          label,
          apiKey: model.apiKey,
          onChange: (apiKey) => RunTriggerMessage.ChangedApiKey({ apiKey }),
        }),
      ),
      Button({
        html,
        props: { disabled: !html.props.ready || !hasKey(model.apiKey) },
        onPress: RunTriggerMessage.Pressed(),
      }).children(messages.text("submit")),
    );
  },
});
